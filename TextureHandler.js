'use strict';

/**
 * TextureHandler — Handles texture loading and procedural generation
 *
 * Supports loading textures from URLs with async image loading,
 * and generating procedural textures for testing.
 */

/**
 * Load a texture from a URL
 * Uses a placeholder color while the image loads asynchronously
 *
 * @param {string} url - The URL of the texture image
 * @param {function} onLoadCallback - Optional callback when texture loads
 * @returns {WebGLTexture} The texture object
 */
function loadTexture(url, onLoadCallback) {
    const texture = gl.createTexture();

    gl.bindTexture(gl.TEXTURE_2D, texture);

    // Set texture parameters
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Fill with placeholder color (blue) until image loads
    const placeholderPixel = new Uint8Array([128, 128, 255, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, placeholderPixel);

    // Load image asynchronously
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = function() {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);

        if (onLoadCallback) {
            onLoadCallback();
        }
    };
    image.onerror = function() {
        console.warn('Failed to load texture:', url);
    };
    image.src = url;

    return texture;
}

/**
 * Create a procedural diffuse texture
 * Generates a warm-colored ripple pattern matching the sinusoidal surface
 *
 * @param {number} size - Texture resolution (width and height)
 * @returns {WebGLTexture} The generated texture
 */
function createProceduralDiffuseTexture(size) {
    const texture = gl.createTexture();
    const pixels = new Uint8Array(size * size * 4);

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const index = (y * size + x) * 4;

            // Create a subtle pattern with warm colors
            const u = x / size;
            const v = y / size;

            // Ripple pattern
            const pattern = Math.sin(u * 8 * Math.PI) * 0.1 + Math.sin(v * 6 * Math.PI) * 0.1;

            // Base warm orange-peach color with variation
            const r = Math.floor(255 * (0.95 + pattern * 0.05));
            const g = Math.floor(255 * (0.65 + pattern * 0.1 + v * 0.1));
            const b = Math.floor(255 * (0.45 + pattern * 0.1));

            pixels[index + 0] = Math.min(255, Math.max(0, r));
            pixels[index + 1] = Math.min(255, Math.max(0, g));
            pixels[index + 2] = Math.min(255, Math.max(0, b));
            pixels[index + 3] = 255;
        }
    }

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);

    return texture;
}

/**
 * Create a procedural specular texture
 * Generates varying shininess across the surface
 *
 * @param {number} size - Texture resolution (width and height)
 * @returns {WebGLTexture} The generated texture
 */
function createProceduralSpecularTexture(size) {
    const texture = gl.createTexture();
    const pixels = new Uint8Array(size * size * 4);

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const index = (y * size + x) * 4;

            const u = x / size;
            const v = y / size;

            // Varying specular intensity — brighter toward center
            const centerDist = Math.sqrt((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5));
            const specIntensity = 0.3 + 0.7 * (1 - Math.min(1, centerDist * 2));

            // Add some noise
            const noise = Math.sin(u * 20) * Math.cos(v * 20) * 0.1;
            const value = Math.floor(255 * Math.min(1, Math.max(0, specIntensity + noise)));

            pixels[index + 0] = value;
            pixels[index + 1] = value;
            pixels[index + 2] = value;
            pixels[index + 3] = 255;
        }
    }

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);

    return texture;
}

/**
 * Create a procedural normal map texture
 * Generates tangent-space normals with a bumpy pattern
 *
 * Normal map encoding: RGB = (normal.xyz + 1) / 2
 * So a flat surface (normal pointing up in tangent space) is RGB(128, 128, 255)
 *
 * @param {number} size - Texture resolution (width and height)
 * @returns {WebGLTexture} The generated texture
 */
function createProceduralNormalTexture(size) {
    const texture = gl.createTexture();
    const pixels = new Uint8Array(size * size * 4);

    // Generate height map first, then compute normals from it
    const heightMap = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = x / size;
            const v = y / size;

            // Create a bumpy pattern
            const h1 = Math.sin(u * 12 * Math.PI) * Math.sin(v * 12 * Math.PI) * 0.5;
            const h2 = Math.sin(u * 24 * Math.PI + 1.0) * Math.sin(v * 24 * Math.PI + 0.5) * 0.25;
            const h3 = Math.sin(u * 48 * Math.PI + 2.0) * Math.sin(v * 48 * Math.PI + 1.5) * 0.125;

            heightMap[y * size + x] = h1 + h2 + h3;
        }
    }

    // Compute normals from height map using central differences
    const bumpScale = 2.0;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const index = (y * size + x) * 4;

            // Get neighboring heights with wrapping
            const xPrev = (x - 1 + size) % size;
            const xNext = (x + 1) % size;
            const yPrev = (y - 1 + size) % size;
            const yNext = (y + 1) % size;

            const hLeft = heightMap[y * size + xPrev];
            const hRight = heightMap[y * size + xNext];
            const hDown = heightMap[yPrev * size + x];
            const hUp = heightMap[yNext * size + x];

            // Compute normal using central differences
            const dx = (hRight - hLeft) * bumpScale;
            const dy = (hUp - hDown) * bumpScale;

            // Normal in tangent space
            let nx = -dx;
            let ny = -dy;
            let nz = 1.0;

            // Normalize
            const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
            nx /= length;
            ny /= length;
            nz /= length;

            // Encode to RGB: (n + 1) / 2 * 255
            pixels[index + 0] = Math.floor((nx + 1) * 0.5 * 255);
            pixels[index + 1] = Math.floor((ny + 1) * 0.5 * 255);
            pixels[index + 2] = Math.floor((nz + 1) * 0.5 * 255);
            pixels[index + 3] = 255;
        }
    }

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);

    return texture;
}
