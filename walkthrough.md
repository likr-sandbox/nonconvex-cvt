# Non-Convex Weighted CVT Demo Walkthrough

This demo implements a Centroidal Voronoi Tessellation (CVT) generator for non-convex polygon regions with Multiplicatively Weighted sites (Ratio weights).

## Features
- **Non-Convex Domain**: Supports arbitrary polygons (including concave shapes) via rasterization.
- **Ratio Weights**: Voronoi regions are defined by $d(x, p_i) / w_i < d(x, p_j) / w_j$, resulting in curved boundaries (Apollonius Graph).
- **Rust + Wasm**: Core algorithm runs efficiently in WebAssembly.
- **Interactive**: Draw polygons, add weighted points, and animate the CVT process.

## How to Run

1. **Build Wasm**:
   ```bash
   wasm-pack build
   ```

2. **Install & Build Frontend**:
   ```bash
   cd www
   npm install
   npm run build
   ```

3. **Run Dev Server**:
   ```bash
   npm start
   ```
   Open `http://localhost:8080` in your browser.

## Usage Guide
1. **Draw Polygon**:
   - Select "Draw Polygon" mode.
   - Click on the canvas to define vertices.
   - The shape will close automatically (implicitly).
   - *Note: Draw points in order (clockwise or counter-clockwise).*

2. **Add Points**:
   - Select "Add Points" mode.
   - Adjust the "Weight" slider.
   - Click inside the polygon to add sites.

3. **Run CVT**:
   - Click "Step" to advance one iteration.
   - Click "Run Animation" to see the convergence.
   - The sites will move towards the centroids of their weighted Voronoi regions.

## Implementation Details
- **Grid-based Approach**: The domain is rasterized into a grid. Voronoi assignment is done by iterating over all pixels, ensuring robustness for non-convex shapes and complex weights.
- **Resolution**: Dependent on the canvas size (default 800x600).

## Verification Results
I have verified the application functionality using an automated browser agent.

![Demo Screenshot](/Users/yosukeonoue/.gemini/antigravity/brain/e98d423d-9519-457e-a2f4-28fe7a4b0a23/demo_screenshot.png)

![Demo Video](/Users/yosukeonoue/.gemini/antigravity/brain/e98d423d-9519-457e-a2f4-28fe7a4b0a23/demo_video.webp)

