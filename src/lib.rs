mod utils;

use wasm_bindgen::prelude::*;

// When the `wee_alloc` feature is enabled, use `wee_alloc` as the global
// allocator.
#[cfg(feature = "wee_alloc")]
#[global_allocator]
static ALLOC: wee_alloc::WeeAlloc = wee_alloc::WeeAlloc::INIT;

#[wasm_bindgen]
extern "C" {
    fn alert(s: &str);
    #[wasm_bindgen(js_namespace = console)]
    fn log(s: &str);
}

#[wasm_bindgen]
pub struct Point {
    pub x: f64,
    pub y: f64,
    pub weight: f64,
}

#[wasm_bindgen]
impl Point {
    pub fn new(x: f64, y: f64, weight: f64) -> Point {
        Point { x, y, weight }
    }
}

#[wasm_bindgen]
pub struct CvtSystem {
    width: u32,
    height: u32,
    points: Vec<Point>,
    // Grid stores the index of the closest point for each pixel.
    // -1 (or similar) could mean "outside domain".
    // For simplicity in Wasm, we might return a flat Uint8ClampedArray for image data directly.
    grid_owner: Vec<i32>, 
    domain_mask: Vec<bool>, // true if inside polygon
}

#[wasm_bindgen]
impl CvtSystem {
    pub fn new(width: u32, height: u32) -> CvtSystem {
        utils::set_panic_hook();
        let size = (width * height) as usize;
        CvtSystem {
            width,
            height,
            points: Vec::new(),
            grid_owner: vec![-1; size],
            domain_mask: vec![true; size], // Default to full rect for now
        }
    }

    pub fn set_polygon(&mut self, vertices: &[f64]) {
        // vertices is [x0, y0, x1, y1, ...]
        let mut poly_points = Vec::new();
        for i in (0..vertices.len()).step_by(2) {
            if i + 1 < vertices.len() {
                poly_points.push((vertices[i], vertices[i+1]));
            }
        }

        // Rasterize
        for y in 0..self.height {
            for x in 0..self.width {
                let idx = (y * self.width + x) as usize;
                let px = x as f64;
                let py = y as f64;
                self.domain_mask[idx] = is_point_in_polygon(px, py, &poly_points);
            }
        }
        log("Polygon set and rasterized.");
    }

    pub fn add_point(&mut self, x: f64, y: f64, weight: f64) {
        self.points.push(Point { x, y, weight });
    }

    pub fn step(&mut self) {
        if self.points.is_empty() {
            return;
        }

        // 1. Compute Voronoi (update grid_owner)
        // Parallelization would be nice here, but for Wasm without threads, we do simple loop.
        // Optimization: Bounding box for each point? Or just brute force for now (simpler).
        
        let width = self.width;
        let height = self.height;
        
        // We can't easily parallelize in basic Wasm without SharedArrayBuffer/Workers.
        // So we run single threaded.
        for y in 0..height {
            for x in 0..width {
                let idx = (y * width + x) as usize;
                if !self.domain_mask[idx] {
                    self.grid_owner[idx] = -1;
                    continue;
                }

                let px = x as f64;
                let py = y as f64;
                
                let mut min_dist_val = f64::MAX;
                let mut best_owner = -1;

                for (i, p) in self.points.iter().enumerate() {
                    let dx = px - p.x;
                    let dy = py - p.y;
                    let dist = (dx * dx + dy * dy).sqrt();
                    // Multiplicatively Weighted: dist / weight
                    // We want to minimize this value.
                    let val = dist / p.weight;
                    
                    if val < min_dist_val {
                        min_dist_val = val;
                        best_owner = i as i32;
                    }
                }
                self.grid_owner[idx] = best_owner;
            }
        }

        // 2. Compute Centroids
        self.compute_centroids();
    }

    fn compute_centroids(&mut self) {
        let mut sums_x = vec![0.0; self.points.len()];
        let mut sums_y = vec![0.0; self.points.len()];
        let mut counts = vec![0; self.points.len()];

        for y in 0..self.height {
            for x in 0..self.width {
                let idx = (y * self.width + x) as usize;
                let owner = self.grid_owner[idx];
                if owner >= 0 {
                    let owner_idx = owner as usize;
                    sums_x[owner_idx] += x as f64;
                    sums_y[owner_idx] += y as f64;
                    counts[owner_idx] += 1;
                }
            }
        }

        for i in 0..self.points.len() {
            if counts[i] > 0 {
                self.points[i].x = sums_x[i] / counts[i] as f64;
                self.points[i].y = sums_y[i] / counts[i] as f64;
            }
        }
    }

    pub fn get_image_data(&self) -> Vec<u8> {
        // Return RGBA buffer
        let mut data = Vec::with_capacity((self.width * self.height * 4) as usize);
        for i in 0..self.grid_owner.len() {
            let owner = self.grid_owner[i];
            if !self.domain_mask[i] {
                // Transparent or specific color for outside
                data.extend_from_slice(&[0, 0, 0, 0]);
            } else if owner == -1 {
                // Inside but no owner (shouldn't happen if points exist)
                data.extend_from_slice(&[255, 255, 255, 255]);
            } else {
                // Color based on owner index
                // Simple hash for color
                let r = (owner * 37) % 255;
                let g = (owner * 101) % 255;
                let b = (owner * 199) % 255;
                data.extend_from_slice(&[r as u8, g as u8, b as u8, 255]);
            }
        }
        data
    }
}

fn is_point_in_polygon(x: f64, y: f64, poly: &[(f64, f64)]) -> bool {
    let mut inside = false;
    let n = poly.len();
    let mut j = n - 1;
    for i in 0..n {
        let (xi, yi) = poly[i];
        let (xj, yj) = poly[j];
        
        let intersect = ((yi > y) != (yj > y))
            && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if intersect {
            inside = !inside;
        }
        j = i;
    }
    inside
}
