'use strict';

// Global WebGL variables
let gl;
let shProgram;
let spaceball;
let surface;

// Light animation state
let lightAngle = 0;
const lightRadius = 4.0;
const lightHeight = 1.5;
const lightSpeed = 0.015;

// Animation frame ID for cleanup
let animationFrameId = null;

/**
 * ShaderProgram constructor — encapsulates a WebGL shader program
 */
function ShaderProgram(name, program) {
    this.name = name;
    this.prog = program;

    // Attribute locations
    this.iAttribVertex = -1;
    this.iAttribNormal = -1;

    // Uniform locations
    this.iModelViewProjectionMatrix = -1;
    this.iModelViewMatrix = -1;
    this.iNormalMatrix = -1;
    this.iLightPosition = -1;

    this.Use = function() {
        gl.useProgram(this.prog);
    };
}

/**
 * Compute the inverse of a 4x4 matrix
 * Uses the m4 library's inverse function
 */
function invertMatrix(matrix) {
    return m4.inverse(matrix);
}

/**
 * Compute the transpose of a 4x4 matrix
 */
function transposeMatrix(matrix) {
    return m4.transpose(matrix);
}

/**
 * Main draw function — renders the shaded surface
 */
function draw() {
    gl.clearColor(0.12, 0.08, 0.06, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Projection matrix (perspective)
    const fieldOfView = Math.PI / 8;
    const aspectRatio = 1;
    const nearPlane = 8;
    const farPlane = 12;
    let projection = m4.perspective(fieldOfView, aspectRatio, nearPlane, farPlane);

    // View matrix from trackball rotator
    let modelView = spaceball.getViewMatrix();

    // Apply initial rotation to show surface at interesting angle
    let initialRotation = m4.axisRotation([0.707, 0.707, 0], 0.7);
    let translateToViewDistance = m4.translation(0, 0, -10);

    // Combine transformations
    let transformedModelView = m4.multiply(initialRotation, modelView);
    transformedModelView = m4.multiply(translateToViewDistance, transformedModelView);

    // Model-View-Projection matrix
    let modelViewProjection = m4.multiply(projection, transformedModelView);

    // Normal matrix = transpose(inverse(modelView))
    // This correctly transforms normals even with non-uniform scaling
    let normalMatrix = transposeMatrix(invertMatrix(transformedModelView));

    // Compute light position (rotating around the surface)
    const lightX = lightRadius * Math.cos(lightAngle);
    const lightY = lightRadius * Math.sin(lightAngle);
    const lightZ = lightHeight;

    // Transform light position to view space
    let lightViewPosition = m4.transformPoint(transformedModelView, [lightX, lightY, lightZ]);

    // Send uniforms to shader
    gl.uniformMatrix4fv(shProgram.iModelViewProjectionMatrix, false, modelViewProjection);
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, transformedModelView);
    gl.uniformMatrix4fv(shProgram.iNormalMatrix, false, normalMatrix);
    gl.uniform3fv(shProgram.iLightPosition, lightViewPosition);

    // Draw the surface
    surface.Draw();
}

/**
 * Animation loop — updates light position and redraws
 */
function animate() {
    lightAngle += lightSpeed;
    if (lightAngle > 2 * Math.PI) {
        lightAngle -= 2 * Math.PI;
    }

    draw();
    animationFrameId = requestAnimationFrame(animate);
}

/**
 * Regenerate the surface mesh with new segment counts
 */
function regenerateSurface() {
    const meshData = createSurfaceMesh(numberOfUSegments, numberOfVSegments);
    surface.BufferData(meshData.vertices, meshData.normals, meshData.indices);
}

/**
 * Handle U segments slider change
 */
function onUSegmentsChange(value) {
    numberOfUSegments = parseInt(value);
    document.getElementById('uSegmentsValue').textContent = value;
    regenerateSurface();
}

/**
 * Handle V segments slider change
 */
function onVSegmentsChange(value) {
    numberOfVSegments = parseInt(value);
    document.getElementById('vSegmentsValue').textContent = value;
    regenerateSurface();
}

/**
 * Initialize WebGL — set up shaders, buffers, and models
 */
function initGL() {
    // Compile and link shader program
    let program = createProgram(gl, vertexShaderSource, fragmentShaderSource);

    shProgram = new ShaderProgram('Gouraud', program);
    shProgram.Use();

    // Get attribute locations
    shProgram.iAttribVertex = gl.getAttribLocation(program, "vertex");
    shProgram.iAttribNormal = gl.getAttribLocation(program, "normal");

    // Get uniform locations
    shProgram.iModelViewProjectionMatrix = gl.getUniformLocation(program, "ModelViewProjectionMatrix");
    shProgram.iModelViewMatrix = gl.getUniformLocation(program, "ModelViewMatrix");
    shProgram.iNormalMatrix = gl.getUniformLocation(program, "NormalMatrix");
    shProgram.iLightPosition = gl.getUniformLocation(program, "lightPosition");

    // Create surface model
    surface = new Model('Surface');
    regenerateSurface();

    // Enable depth testing and back-face culling
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
}

/**
 * Create and compile a WebGL shader program
 */
function createProgram(gl, vShaderSource, fShaderSource) {
    // Compile vertex shader
    let vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, vShaderSource);
    gl.compileShader(vertexShader);
    if (!gl.getShaderParameter(vertexShader, gl.COMPILE_STATUS)) {
        throw new Error("Vertex shader error: " + gl.getShaderInfoLog(vertexShader));
    }

    // Compile fragment shader
    let fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, fShaderSource);
    gl.compileShader(fragmentShader);
    if (!gl.getShaderParameter(fragmentShader, gl.COMPILE_STATUS)) {
        throw new Error("Fragment shader error: " + gl.getShaderInfoLog(fragmentShader));
    }

    // Link program
    let program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error("Shader link error: " + gl.getProgramInfoLog(program));
    }

    return program;
}

/**
 * Initialize the application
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

    // Set up trackball rotation
    spaceball = new TrackballRotator(canvas, function() {
        // Don't call draw here — animation loop handles it
    }, 0);

    // Set up slider event handlers
    const uSlider = document.getElementById('uSegments');
    const vSlider = document.getElementById('vSegments');

    if (uSlider) {
        uSlider.addEventListener('input', function() {
            onUSegmentsChange(this.value);
        });
        document.getElementById('uSegmentsValue').textContent = uSlider.value;
    }

    if (vSlider) {
        vSlider.addEventListener('input', function() {
            onVSegmentsChange(this.value);
        });
        document.getElementById('vSegmentsValue').textContent = vSlider.value;
    }

    // Start animation loop
    animate();
}
