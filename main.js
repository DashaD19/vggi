'use strict';

// Global WebGL variables
let gl;                         // The WebGL context
let shProgram;                  // The shader program
let spaceball;                  // TrackballRotator for mouse interaction

// Surface models — two separate sets of polylines as required by assignment
// U polylines = circles at fixed radius (beta varies from 0 to 2π)
// V polylines = radial lines at fixed angle (r varies from center to edge)
let uPolylinesModel;
let vPolylinesModel;

// Wireframe colors — warm palette for visual appeal
const U_POLYLINE_COLOR = [1.0, 0.6, 0.2, 1.0];  // Orange for U polylines
const V_POLYLINE_COLOR = [1.0, 0.4, 0.4, 1.0];  // Coral for V polylines
const BACKGROUND_COLOR = [0.15, 0.1, 0.1, 1.0]; // Dark brown background

/**
 * ShaderProgram constructor — encapsulates a WebGL shader program
 *
 * Stores the program object and locations of all shader variables.
 *
 * @param {string} name - Identifier for this shader program
 * @param {WebGLProgram} program - The compiled and linked shader program
 */
function ShaderProgram(name, program) {
    this.name = name;
    this.prog = program;

    // Attribute locations
    this.iAttribVertex = -1;

    // Uniform locations
    this.iColor = -1;
    this.iModelViewProjectionMatrix = -1;

    /**
     * Activate this shader program for rendering
     */
    this.Use = function() {
        gl.useProgram(this.prog);
    };
}

/**
 * Main draw function — renders the surface wireframe
 *
 * This function is called initially and whenever the view changes
 * (e.g., when the user rotates the model with the mouse).
 */
function draw() {
    // Clear the canvas with a dark background
    gl.clearColor(BACKGROUND_COLOR[0], BACKGROUND_COLOR[1], BACKGROUND_COLOR[2], BACKGROUND_COLOR[3]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Set up perspective projection
    const fieldOfView = Math.PI / 8;
    const aspectRatio = 1;
    const nearPlane = 8;
    const farPlane = 12;
    let projection = m4.perspective(fieldOfView, aspectRatio, nearPlane, farPlane);

    // Get the view matrix from the trackball rotator
    let modelView = spaceball.getViewMatrix();

    // Apply initial rotation to show the surface at an interesting angle
    let initialRotation = m4.axisRotation([0.707, 0.707, 0], 0.7);
    let translateToViewDistance = m4.translation(0, 0, -10);

    // Combine transformations: rotation, then initial rotation, then translation
    let transformedModelView = m4.multiply(initialRotation, modelView);
    transformedModelView = m4.multiply(translateToViewDistance, transformedModelView);

    // Compute the final model-view-projection matrix
    let modelViewProjection = m4.multiply(projection, transformedModelView);

    // Send the transformation matrix to the shader
    gl.uniformMatrix4fv(shProgram.iModelViewProjectionMatrix, false, modelViewProjection);

    // Draw U polylines (circles) in warm orange color
    gl.uniform4fv(shProgram.iColor, U_POLYLINE_COLOR);
    uPolylinesModel.Draw();

    // Draw V polylines (radial lines) in coral/peach color
    gl.uniform4fv(shProgram.iColor, V_POLYLINE_COLOR);
    vPolylinesModel.Draw();
}

/**
 * Initialize WebGL — set up shaders, buffers, and models
 *
 * This function is called once after the WebGL context is obtained.
 */
function initGL() {
    // Compile and link the shader program
    let program = createProgram(gl, vertexShaderSource, fragmentShaderSource);

    // Create and configure the shader program object
    shProgram = new ShaderProgram('Basic', program);
    shProgram.Use();

    // Get shader variable locations
    shProgram.iAttribVertex = gl.getAttribLocation(program, "vertex");
    shProgram.iModelViewProjectionMatrix = gl.getUniformLocation(program, "ModelViewProjectionMatrix");
    shProgram.iColor = gl.getUniformLocation(program, "color");

    // Create the U polylines model (circles at constant radius)
    uPolylinesModel = new Model('U-Polylines');
    const uVertices = createUPolylinesData();
    const uPolylineCount = numberOfUSegments + 1;
    const uVerticesPerPolyline = numberOfVSegments + 1;
    uPolylinesModel.BufferData(uVertices, uPolylineCount, uVerticesPerPolyline);

    // Create the V polylines model (radial lines at constant angle)
    vPolylinesModel = new Model('V-Polylines');
    const vVertices = createVPolylinesData();
    const vPolylineCount = numberOfVSegments + 1;
    const vVerticesPerPolyline = numberOfUSegments + 1;
    vPolylinesModel.BufferData(vVertices, vPolylineCount, vVerticesPerPolyline);

    // Enable depth testing for proper 3D rendering
    gl.enable(gl.DEPTH_TEST);
}

/**
 * Create and compile a WebGL shader program
 *
 * @param {WebGLRenderingContext} gl - The WebGL context
 * @param {string} vShaderSource - Vertex shader source code
 * @param {string} fShaderSource - Fragment shader source code
 * @returns {WebGLProgram} The compiled and linked program
 * @throws {Error} If compilation or linking fails
 */
function createProgram(gl, vShaderSource, fShaderSource) {
    // Compile vertex shader
    let vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, vShaderSource);
    gl.compileShader(vertexShader);
    if (!gl.getShaderParameter(vertexShader, gl.COMPILE_STATUS)) {
        throw new Error("Error in vertex shader: " + gl.getShaderInfoLog(vertexShader));
    }

    // Compile fragment shader
    let fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, fShaderSource);
    gl.compileShader(fragmentShader);
    if (!gl.getShaderParameter(fragmentShader, gl.COMPILE_STATUS)) {
        throw new Error("Error in fragment shader: " + gl.getShaderInfoLog(fragmentShader));
    }

    // Link program
    let program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error("Link error in program: " + gl.getProgramInfoLog(program));
    }

    return program;
}

/**
 * Initialize the application — called when the page loads
 *
 * Sets up the WebGL context, initializes the scene, and
 * configures mouse interaction for rotation.
 */
function init() {
    let canvas;

    try {
        canvas = document.getElementById("webglcanvas");
        gl = canvas.getContext("webgl");
        if (!gl) {
            throw "Browser does not support WebGL";
        }
    } catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not get a WebGL graphics context.</p>";
        return;
    }

    try {
        initGL();
    } catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not initialize WebGL: " + e + "</p>";
        return;
    }

    // Set up trackball rotation with mouse
    spaceball = new TrackballRotator(canvas, draw, 0);

    // Initial render
    draw();
}
