import * as wasm from "nonconvex-voronoi";

const canvas = document.getElementById('cvt-canvas');
const ctx = canvas.getContext('2d');
const width = canvas.width;
const height = canvas.height;

// Initialize Wasm system
const cvtSystem = wasm.CvtSystem.new(width, height);

// UI State
let isRunning = false;
let animationId = null;
let mode = 'draw'; // 'draw' or 'add_points'
let currentPolygon = []; // List of {x, y}

// UI Elements
// UI Elements
const btnModeDraw = document.getElementById('btn-mode-draw');
const btnModeAdd = document.getElementById('btn-mode-add');
const instructionPanel = document.getElementById('instruction-panel');
const groupDrawActions = document.getElementById('group-draw-actions');
const groupPointActions = document.getElementById('group-point-actions');
const btnClosePoly = document.getElementById('btn-close-poly');
const btnClearPoly = document.getElementById('btn-clear-poly');
const btnClearPoints = document.getElementById('btn-clear-points');

const inputWeight = document.getElementById('input-weight');
const valWeight = document.getElementById('val-weight');
const inputNumPoints = document.getElementById('input-num-points');
const btnAddBatch = document.getElementById('btn-add-batch');

const btnStep = document.getElementById('btn-step');
const btnRun = document.getElementById('btn-run');
const statusSpan = document.getElementById('status');

let isPolygonClosed = false;

// Helper to switch mode
function setMode(newMode) {
    mode = newMode;
    if (mode === 'draw') {
        btnModeDraw.classList.add('active');
        btnModeAdd.classList.remove('active');
        groupDrawActions.style.display = 'flex';
        groupPointActions.style.display = 'none';
        instructionPanel.textContent = isPolygonClosed
            ? "Polygon is closed. Clear to redraw."
            : "Click to add vertices. Click 'Close Polygon' to finish.";
    } else {
        if (!isPolygonClosed) {
            alert("Please close the polygon first!");
            setMode('draw');
            return;
        }
        btnModeDraw.classList.remove('active');
        btnModeAdd.classList.add('active');
        groupDrawActions.style.display = 'none';
        groupPointActions.style.display = 'flex';
        instructionPanel.textContent = "Click inside to add points, or use Batch Add.";
    }
}

// Event Listeners
btnModeDraw.addEventListener('click', () => setMode('draw'));
btnModeAdd.addEventListener('click', () => setMode('add_points'));

btnClosePoly.addEventListener('click', () => {
    if (currentPolygon.length < 6) { // Need at least 3 points (6 coords)
        alert("Need at least 3 points!");
        return;
    }
    isPolygonClosed = true;
    btnClosePoly.style.display = 'none';

    // Send to Wasm
    cvtSystem.set_polygon(new Float64Array(currentPolygon));

    drawPolygonOutline();
    instructionPanel.textContent = "Polygon closed. Switch to 'Add Points' mode.";
});

btnClearPoly.addEventListener('click', () => {
    location.reload();
});

btnClearPoints.addEventListener('click', () => {
    location.reload();
});

inputWeight.addEventListener('input', (e) => {
    valWeight.textContent = e.target.value;
});

btnAddBatch.addEventListener('click', () => {
    const n = parseInt(inputNumPoints.value, 10);
    const w = parseFloat(inputWeight.value);

    // Simple rejection sampling to find points inside polygon
    // Since we don't have is_point_in_polygon exposed easily in JS (it's in Rust),
    // we can either expose it or just try random points and let Rust handle it?
    // Actually, add_point in Rust doesn't check if it's inside (it just adds to list).
    // The step() function filters them.
    // But for UI, we want them inside.
    // Let's just generate random points in bounding box.
    // Or better: use the Wasm system to check? 
    // For now, let's just generate random points in canvas and let the user see.
    // Ideally we should check.

    // Let's compute bounding box of polygon
    let minX = width, maxX = 0, minY = height, maxY = 0;
    for (let i = 0; i < currentPolygon.length; i += 2) {
        const x = currentPolygon[i];
        const y = currentPolygon[i + 1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }

    for (let i = 0; i < n; i++) {
        const x = minX + Math.random() * (maxX - minX);
        const y = minY + Math.random() * (maxY - minY);
        // We won't check strictly if inside here to keep it simple, 
        // but bounding box is a good start.
        cvtSystem.add_point(x, y, w);
    }
    render();
});

btnStep.addEventListener('click', () => {
    step();
});

btnRun.addEventListener('click', () => {
    if (isRunning) {
        stop();
    } else {
        start();
    }
});

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (mode === 'draw') {
        if (isPolygonClosed) return;

        currentPolygon.push(x, y);
        drawPolygonOutline();

        if (currentPolygon.length >= 6) {
            btnClosePoly.style.display = 'inline-block';
        }
    } else if (mode === 'add_points') {
        const w = parseFloat(inputWeight.value);
        cvtSystem.add_point(x, y, w);
        render();
    }
});

function drawPolygonOutline() {
    if (currentPolygon.length < 2) return;
    ctx.strokeStyle = 'red';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(currentPolygon[0], currentPolygon[1]);
    for (let i = 2; i < currentPolygon.length; i += 2) {
        ctx.lineTo(currentPolygon[i], currentPolygon[i + 1]);
    }
    if (isPolygonClosed) {
        ctx.closePath();
    }
    ctx.stroke();

    // Draw vertices
    ctx.fillStyle = 'blue';
    for (let i = 0; i < currentPolygon.length; i += 2) {
        ctx.beginPath();
        ctx.arc(currentPolygon[i], currentPolygon[i + 1], 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

function step() {
    const startTime = performance.now();
    cvtSystem.step();
    render();
    const dt = performance.now() - startTime;
    statusSpan.textContent = `Step: ${dt.toFixed(1)}ms`;
}

function render() {
    // Get image data from Wasm
    const dataPtr = cvtSystem.get_image_data();
    // Note: In a real app, we'd use memory view, but here we returned a Vec<u8> copy for simplicity in the skeleton.
    // Optimization: Use direct memory access later.
    const data = new Uint8ClampedArray(dataPtr);
    const imageData = new ImageData(data, width, height);
    ctx.putImageData(imageData, 0, 0);

    // Overlay polygon outline
    drawPolygonOutline();
}



function start() {
    isRunning = true;
    btnRun.textContent = "Stop Animation";
    loop();
}

function stop() {
    isRunning = false;
    btnRun.textContent = "Run Animation";
    if (animationId) cancelAnimationFrame(animationId);
}

function loop() {
    if (!isRunning) return;
    step();
    animationId = requestAnimationFrame(loop);
}

// Initial render
render();
