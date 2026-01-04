'use strict';

/**
 * TextureHandler — Handles texture loading from image files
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
