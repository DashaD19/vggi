'use strict';

// Surface of Revolution of a General Sinusoid
// Parametric equations:
//   x(r, β) = r · cos(β)
//   y(r, β) = r · sin(β)
//   z(r, β) = a · cos(n · π · r / R)

// Surface parameters
const surfaceAmplitude = 0.3;
const numberOfHalfWaves = 3;
const maximumRadius = 1.5;

// Default mesh resolution (will be updated by sliders)
let numberOfUSegments = 20;
let numberOfVSegments = 36;

/**
 * Compute a point on the surface
 * @param {number} radialDistance - The r parameter
 * @param {number} angularPosition - The β parameter (radians)
 * @returns {number[]} [x, y, z]
 */
function computeSurfacePoint(radialDistance, angularPosition) {
    const x = radialDistance * Math.cos(angularPosition);
    const y = radialDistance * Math.sin(angularPosition);
    const z = surfaceAmplitude * Math.cos(numberOfHalfWaves * Math.PI * radialDistance / maximumRadius);
    return [x, y, z];
}

/**
 * Vertex class for mesh construction
 * Stores position, accumulated normal, and list of adjacent triangles
 */
function Vertex(position) {
    this.position = position;
    this.normal = [0, 0, 0];
    this.triangleIndices = [];
}

/**
 * Triangle class for mesh construction
 * Stores vertex indices and computed facet normal
 */
function Triangle(vertexIndex0, vertexIndex1, vertexIndex2) {
    this.v0 = vertexIndex0;
    this.v1 = vertexIndex1;
    this.v2 = vertexIndex2;
    this.normal = [0, 0, 0];
}

/**
 * Compute the cross product of two 3D vectors
 */
function crossProduct(a, b) {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    ];
}

/**
 * Subtract two 3D vectors
 */
function subtractVectors(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/**
 * Normalize a 3D vector
 */
function normalizeVector(v) {
    const length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    if (length > 1e-10) {
        return [v[0] / length, v[1] / length, v[2] / length];
    }
    return [0, 0, 1];
}

/**
 * Generate the surface mesh with vertices, normals, and indices
 * Uses Facet Average method for computing vertex normals
 *
 * @param {number} uSegments - Number of radial segments
 * @param {number} vSegments - Number of angular segments
 * @returns {object} { vertices, normals, indices }
 */
function createSurfaceMesh(uSegments, vSegments) {
    const vertexObjects = [];
    const triangleObjects = [];

    // Small offset to avoid pole singularity
    const minimumRadius = 0.001;
    const radialStep = (maximumRadius - minimumRadius) / uSegments;

    // Step 1: Generate all vertices
    // Note: We create vSegments vertices per ring (not vSegments+1)
    // to avoid duplicate vertices at the seam. The triangles will wrap around.
    for (let uIndex = 0; uIndex <= uSegments; uIndex++) {
        const currentRadius = minimumRadius + uIndex * radialStep;

        for (let vIndex = 0; vIndex < vSegments; vIndex++) {
            const currentAngle = (vIndex / vSegments) * 2 * Math.PI;
            const position = computeSurfacePoint(currentRadius, currentAngle);
            vertexObjects.push(new Vertex(position));
        }
    }

    // Step 2: Generate triangles and link them to vertices
    // Grid has (uSegments+1) rows and vSegments columns
    // Each quad becomes 2 triangles
    // The last column wraps around to connect with the first column
    for (let uIndex = 0; uIndex < uSegments; uIndex++) {
        for (let vIndex = 0; vIndex < vSegments; vIndex++) {
            // Vertex indices for this quad (with wrap-around for angular direction)
            const bottomLeft = uIndex * vSegments + vIndex;
            const bottomRight = uIndex * vSegments + ((vIndex + 1) % vSegments);
            const topLeft = (uIndex + 1) * vSegments + vIndex;
            const topRight = (uIndex + 1) * vSegments + ((vIndex + 1) % vSegments);

            // Triangle 1: bottomLeft, topLeft, bottomRight
            const triangle1 = new Triangle(bottomLeft, topLeft, bottomRight);
            const triangleIndex1 = triangleObjects.length;
            triangleObjects.push(triangle1);

            // Link triangle to vertices
            vertexObjects[bottomLeft].triangleIndices.push(triangleIndex1);
            vertexObjects[topLeft].triangleIndices.push(triangleIndex1);
            vertexObjects[bottomRight].triangleIndices.push(triangleIndex1);

            // Triangle 2: bottomRight, topLeft, topRight
            const triangle2 = new Triangle(bottomRight, topLeft, topRight);
            const triangleIndex2 = triangleObjects.length;
            triangleObjects.push(triangle2);

            // Link triangle to vertices
            vertexObjects[bottomRight].triangleIndices.push(triangleIndex2);
            vertexObjects[topLeft].triangleIndices.push(triangleIndex2);
            vertexObjects[topRight].triangleIndices.push(triangleIndex2);
        }
    }

    // Step 3: Compute facet normals for each triangle
    for (let triangleIndex = 0; triangleIndex < triangleObjects.length; triangleIndex++) {
        const triangle = triangleObjects[triangleIndex];
        const v0 = vertexObjects[triangle.v0].position;
        const v1 = vertexObjects[triangle.v1].position;
        const v2 = vertexObjects[triangle.v2].position;

        // Two edge vectors
        const edge1 = subtractVectors(v1, v0);
        const edge2 = subtractVectors(v2, v0);

        // Facet normal is cross product of edges
        const facetNormal = crossProduct(edge1, edge2);
        triangle.normal = facetNormal;
    }

    // Step 4: Compute vertex normals using Facet Average method
    // Sum all adjacent facet normals, then normalize
    for (let vertexIndex = 0; vertexIndex < vertexObjects.length; vertexIndex++) {
        const vertex = vertexObjects[vertexIndex];
        let normalSum = [0, 0, 0];

        // Sum normals of all adjacent triangles
        for (let i = 0; i < vertex.triangleIndices.length; i++) {
            const triangle = triangleObjects[vertex.triangleIndices[i]];
            normalSum[0] += triangle.normal[0];
            normalSum[1] += triangle.normal[1];
            normalSum[2] += triangle.normal[2];
        }

        // Normalize the result
        vertex.normal = normalizeVector(normalSum);
    }

    // Step 5: Flatten data into typed arrays for WebGL
    const vertexCount = vertexObjects.length;
    const triangleCount = triangleObjects.length;

    const vertices = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const indices = new Uint16Array(triangleCount * 3);

    // Pack vertex positions
    for (let i = 0; i < vertexCount; i++) {
        vertices[i * 3 + 0] = vertexObjects[i].position[0];
        vertices[i * 3 + 1] = vertexObjects[i].position[1];
        vertices[i * 3 + 2] = vertexObjects[i].position[2];
    }

    // Pack vertex normals
    for (let i = 0; i < vertexCount; i++) {
        normals[i * 3 + 0] = vertexObjects[i].normal[0];
        normals[i * 3 + 1] = vertexObjects[i].normal[1];
        normals[i * 3 + 2] = vertexObjects[i].normal[2];
    }

    // Pack triangle indices
    for (let i = 0; i < triangleCount; i++) {
        indices[i * 3 + 0] = triangleObjects[i].v0;
        indices[i * 3 + 1] = triangleObjects[i].v1;
        indices[i * 3 + 2] = triangleObjects[i].v2;
    }

    return { vertices, normals, indices };
}

/**
 * Model constructor — represents a shaded surface for WebGL rendering
 *
 * Stores vertex positions, normals, and indices in separate buffers.
 * Uses indexed drawing with gl.drawElements for efficient rendering.
 *
 * @param {string} name - Identifier for this model
 */
function Model(name) {
    this.name = name;
    this.iVertexBuffer = gl.createBuffer();
    this.iNormalBuffer = gl.createBuffer();
    this.iIndexBuffer = gl.createBuffer();
    this.indexCount = 0;

    /**
     * Upload mesh data to GPU buffers
     *
     * @param {Float32Array} vertices - Vertex positions
     * @param {Float32Array} normals - Vertex normals
     * @param {Uint16Array} indices - Triangle indices
     */
    this.BufferData = function(vertices, normals, indices) {
        // Upload vertex positions
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

        // Upload vertex normals
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);

        // Upload indices
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

        this.indexCount = indices.length;
    };

    /**
     * Draw the model using indexed triangles
     */
    this.Draw = function() {
        // Bind and set up vertex position attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);

        // Bind and set up vertex normal attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.vertexAttribPointer(shProgram.iAttribNormal, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribNormal);

        // Bind index buffer and draw
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    };
}
