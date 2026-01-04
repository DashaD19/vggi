'use strict';

// Surface of Revolution of a General Sinusoid
// This surface is created by revolving a sinusoidal profile z = a*cos(n*pi*r/R) around the Z-axis

// Surface parameters — control the shape of the sinusoidal surface
const surfaceAmplitude = 0.3;    // Height of the sinusoidal waves
const numberOfHalfWaves = 3;     // Number of half-waves along the radius
const maximumRadius = 1.5;       // Maximum radial extent of the surface

// Mesh resolution — controls the density of the wireframe
// Surface parameters: r (radius from center), beta (angle around Z-axis)
// U polylines = circles (beta varies, r fixed) → need numberOfUSegments+1 circles
// V polylines = radial lines (r varies, beta fixed) → need numberOfVSegments+1 lines
const numberOfUSegments = 15;    // Divisions along radius → 16 concentric circles
const numberOfVSegments = 36;    // Divisions along angle → 37 radial lines (10° apart)

/**
 * Compute a single point on the Surface of Revolution of a General Sinusoid
 *
 * Parametric equations:
 *   x(r, beta) = r * cos(beta)
 *   y(r, beta) = r * sin(beta)
 *   z(r, beta) = amplitude * cos(halfWaves * PI * r / maxRadius)
 *
 * @param {number} radialDistance - The r parameter (distance from Z-axis)
 * @param {number} angularPosition - The beta parameter (angle around Z-axis, in radians)
 * @returns {number[]} Array [x, y, z] representing the point coordinates
 */
function computeSurfacePoint(radialDistance, angularPosition) {
    const x = radialDistance * Math.cos(angularPosition);
    const y = radialDistance * Math.sin(angularPosition);
    const z = surfaceAmplitude * Math.cos(numberOfHalfWaves * Math.PI * radialDistance / maximumRadius);

    return [x, y, z];
}

/**
 * Generate vertex data for U polylines (circles at constant radius)
 *
 * U polylines are curves where the U parameter (beta/angle) varies while
 * the V parameter (r/radius) is held constant. This produces horizontal
 * circles at fixed radial distances from the center.
 *
 * Data structure: All circles are stored in a single flat array.
 * Each circle has (numberOfVSegments + 1) vertices to close the loop.
 *
 * @returns {number[]} Flat array of vertex coordinates [x0,y0,z0, x1,y1,z1, ...]
 */
function createUPolylinesData() {
    const vertexList = [];

    // Small offset to avoid the pole singularity at r=0
    const minimumRadius = 0.001;

    // Step size for radial parameter
    const radialStep = (maximumRadius - minimumRadius) / numberOfUSegments;

    // Generate circles at each radial position
    for (let uIndex = 0; uIndex <= numberOfUSegments; uIndex++) {
        const currentRadius = minimumRadius + uIndex * radialStep;

        // Generate vertices around the circle
        for (let vIndex = 0; vIndex <= numberOfVSegments; vIndex++) {
            const currentAngle = (vIndex / numberOfVSegments) * 2 * Math.PI;

            const [x, y, z] = computeSurfacePoint(currentRadius, currentAngle);
            vertexList.push(x, y, z);
        }
    }

    return vertexList;
}

/**
 * Generate vertex data for V polylines (radial lines at constant angle)
 *
 * V polylines are curves where the V parameter (r/radius) varies while
 * the U parameter (beta/angle) is held constant. This produces radial
 * lines extending from the center outward at fixed angles.
 *
 * Data structure: All radial lines are stored in a single flat array.
 * Each line has (numberOfUSegments + 1) vertices from center to edge.
 *
 * @returns {number[]} Flat array of vertex coordinates [x0,y0,z0, x1,y1,z1, ...]
 */
function createVPolylinesData() {
    const vertexList = [];

    // Small offset to avoid the pole singularity at r=0
    const minimumRadius = 0.001;

    // Step size for radial parameter
    const radialStep = (maximumRadius - minimumRadius) / numberOfUSegments;

    // Generate radial lines at each angular position
    for (let vIndex = 0; vIndex <= numberOfVSegments; vIndex++) {
        const currentAngle = (vIndex / numberOfVSegments) * 2 * Math.PI;

        // Generate vertices along the radial line
        for (let uIndex = 0; uIndex <= numberOfUSegments; uIndex++) {
            const currentRadius = minimumRadius + uIndex * radialStep;

            const [x, y, z] = computeSurfacePoint(currentRadius, currentAngle);
            vertexList.push(x, y, z);
        }
    }

    return vertexList;
}

/**
 * Model constructor — represents a set of polylines for WebGL rendering
 *
 * This Model is designed for wireframe rendering where each polyline
 * is drawn as a GL_LINE_STRIP. The vertex data contains multiple
 * concatenated polylines, and the Draw method iterates through them.
 *
 * @param {string} name - Identifier for this model (for debugging)
 */
function Model(name) {
    this.name = name;
    this.iVertexBuffer = gl.createBuffer();
    this.totalVertexCount = 0;

    // These will be set when BufferData is called
    this.numberOfPolylines = 0;
    this.verticesPerPolyline = 0;

    /**
     * Upload vertex data to GPU and configure the model for drawing
     *
     * @param {number[]} vertices - Flat array of vertex coordinates
     * @param {number} polylineCount - How many polylines are in the data
     * @param {number} verticesPerLine - How many vertices in each polyline
     */
    this.BufferData = function(vertices, polylineCount, verticesPerLine) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);

        this.totalVertexCount = vertices.length / 3;
        this.numberOfPolylines = polylineCount;
        this.verticesPerPolyline = verticesPerLine;
    };

    /**
     * Draw all polylines in this model
     *
     * Each polyline is rendered as a separate GL_LINE_STRIP call.
     * This allows proper visual separation between lines without
     * connecting artifacts.
     */
    this.Draw = function() {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);

        // Draw each polyline as a separate LINE_STRIP
        for (let lineIndex = 0; lineIndex < this.numberOfPolylines; lineIndex++) {
            const startVertex = lineIndex * this.verticesPerPolyline;
            gl.drawArrays(gl.LINE_STRIP, startVertex, this.verticesPerPolyline);
        }
    };
}
