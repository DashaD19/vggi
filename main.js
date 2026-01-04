'use strict';

// Global WebGL variables
let gl;
let shProgram;
let spaceball;
let surface;

// Light animation state
let lightAngle = 0;
const lightRadius = 3.0;
const lightHeight = 2.0;
const lightSpeed = 0.02;

// Texture rotation state
let rotationCenterU = 0.5;
let rotationCenterV = 0.5;
let rotationAngleDegrees = 0;

// Animation frame ID for cleanup
let animationFrameId = null;

/**
 * ShaderProgram constructor — encapsulates a WebGL shader program
 * Extended for CGW with texture rotation uniforms
 */
function ShaderProgram(name, program) {
    this.name = name;
    this.prog = program;

    // Attribute locations
    this.iAttribVertex = -1;
    this.iAttribNormal = -1;
    this.iAttribTexCoord = -1;
    this.iAttribTangent = -1;

    // Matrix uniform locations
    this.iModelViewProjectionMatrix = -1;
    this.iModelViewMatrix = -1;
    this.iNormalMatrix = -1;

    // Lighting uniform
    this.iLightPosition = -1;

    // Texture sampler uniforms
    this.iTextureDiffuse = -1;
    this.iTextureSpecular = -1;
    this.iTextureNormal = -1;

    // Texture rotation uniforms
    this.iRotationCenter = -1;
    this.iRotationAngle = -1;

    this.Use = function() {
        gl.useProgram(this.prog);
    };
}

/**
 * Compute the inverse of a 4x4 matrix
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
 * Main draw function — renders the textured surface with rotated texture coordinates
 */
function draw() {
    gl.clearColor(0.1, 0.07, 0.05, 1.0);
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
    let normalMatrix = transposeMatrix(invertMatrix(transformedModelView));

    // Compute light position (rotating around the surface)
    const lightX = lightRadius * Math.cos(lightAngle);
    const lightY = lightRadius * Math.sin(lightAngle);
    const lightZ = lightHeight;

    // Transform light position to view space
    let lightViewPosition = m4.transformPoint(transformedModelView, [lightX, lightY, lightZ]);

    // Send matrix uniforms to shader
    gl.uniformMatrix4fv(shProgram.iModelViewProjectionMatrix, false, modelViewProjection);
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, transformedModelView);
    gl.uniformMatrix4fv(shProgram.iNormalMatrix, false, normalMatrix);

    // Send light position uniform
    gl.uniform3fv(shProgram.iLightPosition, lightViewPosition);

    // Set texture unit uniforms (textures are bound in Model.Draw)
    gl.uniform1i(shProgram.iTextureDiffuse, 0);
    gl.uniform1i(shProgram.iTextureSpecular, 1);
    gl.uniform1i(shProgram.iTextureNormal, 2);

    // Send texture rotation uniforms
    gl.uniform2fv(shProgram.iRotationCenter, [rotationCenterU, rotationCenterV]);
    gl.uniform1f(shProgram.iRotationAngle, rotationAngleDegrees * Math.PI / 180);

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
    surface.BufferData(
        meshData.vertices,
        meshData.normals,
        meshData.texCoords,
        meshData.tangents,
        meshData.indices
    );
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
 * Handle rotation angle slider change
 */
function onRotationAngleChange(value) {
    rotationAngleDegrees = parseFloat(value);
    document.getElementById('rotationAngleValue').textContent = value + '°';
}

/**
 * Update the center coordinate displays
 */
function updateCenterDisplay() {
    document.getElementById('centerUValue').textContent = rotationCenterU.toFixed(2);
    document.getElementById('centerVValue').textContent = rotationCenterV.toFixed(2);
}

/**
 * Handle keyboard input for rotation center movement
 * W/S moves along V axis, A/D moves along U axis
 */
function handleKeyDown(event) {
    const step = 0.1;
    const key = event.key.toLowerCase();

    switch (key) {
        case 'a':
            rotationCenterU = Math.max(0, rotationCenterU - step);
            updateCenterDisplay();
            break;
        case 'd':
            rotationCenterU = Math.min(1, rotationCenterU + step);
            updateCenterDisplay();
            break;
        case 'w':
            rotationCenterV = Math.min(1, rotationCenterV + step);
            updateCenterDisplay();
            break;
        case 's':
            rotationCenterV = Math.max(0, rotationCenterV - step);
            updateCenterDisplay();
            break;
    }
}

/**
 * Initialize WebGL — set up shaders, buffers, textures, and models
 */
function initGL() {
    // Compile and link shader program
    let program = createProgram(gl, vertexShaderSource, fragmentShaderSource);

    shProgram = new ShaderProgram('TextureRotation', program);
    shProgram.Use();

    // Get attribute locations
    shProgram.iAttribVertex = gl.getAttribLocation(program, "vertex");
    shProgram.iAttribNormal = gl.getAttribLocation(program, "normal");
    shProgram.iAttribTexCoord = gl.getAttribLocation(program, "texCoord");
    shProgram.iAttribTangent = gl.getAttribLocation(program, "tangent");

    // Get matrix uniform locations
    shProgram.iModelViewProjectionMatrix = gl.getUniformLocation(program, "ModelViewProjectionMatrix");
    shProgram.iModelViewMatrix = gl.getUniformLocation(program, "ModelViewMatrix");
    shProgram.iNormalMatrix = gl.getUniformLocation(program, "NormalMatrix");

    // Get lighting uniform location
    shProgram.iLightPosition = gl.getUniformLocation(program, "lightPosition");

    // Get texture sampler uniform locations
    shProgram.iTextureDiffuse = gl.getUniformLocation(program, "textureDiffuse");
    shProgram.iTextureSpecular = gl.getUniformLocation(program, "textureSpecular");
    shProgram.iTextureNormal = gl.getUniformLocation(program, "textureNormal");

    // Get texture rotation uniform locations
    shProgram.iRotationCenter = gl.getUniformLocation(program, "rotationCenter");
    shProgram.iRotationAngle = gl.getUniformLocation(program, "rotationAngle");

    // Create surface model
    surface = new Model('Surface');
    regenerateSurface();

    // Load textures from files
    surface.idTextureDiffuse = loadTexture('textures/diffuse.jpg', draw);
    surface.idTextureSpecular = loadTexture('textures/specular.jpg', draw);
    surface.idTextureNormal = loadTexture('textures/normal.jpg', draw);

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
        // Animation loop handles redraw
    }, 0);

    // Set up slider event handlers
    const uSlider = document.getElementById('uSegments');
    const vSlider = document.getElementById('vSegments');
    const rotationSlider = document.getElementById('rotationAngle');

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

    if (rotationSlider) {
        rotationSlider.addEventListener('input', function() {
            onRotationAngleChange(this.value);
        });
        document.getElementById('rotationAngleValue').textContent = rotationSlider.value + '°';
    }

    // Set up keyboard event handler
    document.addEventListener('keydown', handleKeyDown);

    // Initialize center display
    updateCenterDisplay();

    // Start animation loop
    animate();
}
