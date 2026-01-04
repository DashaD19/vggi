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
 * Compute analytical tangent for a surface of revolution
 * For this surface, the tangent (U direction) is the angular/circumferential direction
 *
 * The parametric derivative ∂P/∂β = (-r·sin(β), r·cos(β), 0)
 * Normalized: T = (-sin(β), cos(β), 0)
 *
 * @param {number} angularPosition - The β parameter (radians)
 * @returns {number[]} Normalized tangent vector
 */
function computeAnalyticalTangent(angularPosition) {
    return [
        -Math.sin(angularPosition),
        Math.cos(angularPosition),
        0
    ];
}

/**
 * Vertex class for mesh construction
 * Stores position, texture coordinates, normal, tangent, and adjacent triangles
 */
function Vertex(position, texCoord, analyticalTangent) {
    this.position = position;
    this.texCoord = texCoord;
    this.analyticalTangent = analyticalTangent;
    this.normal = [0, 0, 0];
    this.tangent = [0, 0, 0];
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
 * Compute the dot product of two 3D vectors
 */
function dotProduct(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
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
 * Apply Gram-Schmidt orthogonalization to tangent, prioritizing normal
 * T' = normalize(T - dot(T, N) * N)
 *
 * @param {number[]} tangent - The tangent vector
 * @param {number[]} normal - The normal vector (must be normalized)
 * @returns {number[]} Orthogonalized and normalized tangent vector
 */
function gramSchmidtOrthogonalize(tangent, normal) {
    const dotTN = dotProduct(tangent, normal);
    const orthogonalTangent = [
        tangent[0] - dotTN * normal[0],
        tangent[1] - dotTN * normal[1],
        tangent[2] - dotTN * normal[2]
    ];

    return normalizeVector(orthogonalTangent);
}

/**
 * Generate the surface mesh with vertices, normals, texture coordinates, tangents, and indices
 * Uses Facet Average method for computing vertex normals
 * Applies Gram-Schmidt orthogonalization to tangents, prioritizing normal
 *
 * @param {number} uSegments - Number of radial segments
 * @param {number} vSegments - Number of angular segments
 * @returns {object} { vertices, normals, texCoords, tangents, indices }
 */
function createSurfaceMesh(uSegments, vSegments) {
    const vertexObjects = [];
    const triangleObjects = [];

    // Small offset to avoid pole singularity
    const minimumRadius = 0.001;
    const radialStep = (maximumRadius - minimumRadius) / uSegments;

    // Step 1: Generate all vertices with positions and texture coordinates
    // Grid: (uSegments+1) rings, (vSegments+1) vertices per ring
    // Extra vertex at vIndex=vSegments duplicates vIndex=0 with texU=1.0 to avoid seam artifact
    const verticesPerRing = vSegments + 1;

    for (let uIndex = 0; uIndex <= uSegments; uIndex++) {
        const currentRadius = minimumRadius + uIndex * radialStep;
        const texV = uIndex / uSegments;

        for (let vIndex = 0; vIndex <= vSegments; vIndex++) {
            // vIndex=vSegments wraps to same position as vIndex=0, but with texU=1.0
            const wrappedVIndex = vIndex % vSegments;
            const currentAngle = (wrappedVIndex / vSegments) * 2 * Math.PI;
            const texU = vIndex / vSegments;  // 0 to 1.0 inclusive

            const position = computeSurfacePoint(currentRadius, currentAngle);
            const texCoord = [texU, texV];
            const analyticalTangent = computeAnalyticalTangent(currentAngle);

            const vertex = new Vertex(position, texCoord, analyticalTangent);
            vertexObjects.push(vertex);
        }
    }

    // Step 2: Generate triangles and link them to vertices
    // Each quad becomes 2 triangles, NO wrap-around needed (seam handled by duplicate vertices)
    for (let uIndex = 0; uIndex < uSegments; uIndex++) {
        for (let vIndex = 0; vIndex < vSegments; vIndex++) {
            const bottomLeft = uIndex * verticesPerRing + vIndex;
            const bottomRight = uIndex * verticesPerRing + vIndex + 1;
            const topLeft = (uIndex + 1) * verticesPerRing + vIndex;
            const topRight = (uIndex + 1) * verticesPerRing + vIndex + 1;

            // Triangle 1: bottomLeft, topLeft, bottomRight
            const triangle1 = new Triangle(bottomLeft, topLeft, bottomRight);
            const triangleIndex1 = triangleObjects.length;
            triangleObjects.push(triangle1);

            vertexObjects[bottomLeft].triangleIndices.push(triangleIndex1);
            vertexObjects[topLeft].triangleIndices.push(triangleIndex1);
            vertexObjects[bottomRight].triangleIndices.push(triangleIndex1);

            // Triangle 2: bottomRight, topLeft, topRight
            const triangle2 = new Triangle(bottomRight, topLeft, topRight);
            const triangleIndex2 = triangleObjects.length;
            triangleObjects.push(triangle2);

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

        const edge1 = subtractVectors(v1, v0);
        const edge2 = subtractVectors(v2, v0);

        triangle.normal = crossProduct(edge1, edge2);
    }

    // Step 4: Compute vertex normals using Facet Average method
    for (let vertexIndex = 0; vertexIndex < vertexObjects.length; vertexIndex++) {
        const vertex = vertexObjects[vertexIndex];
        let normalSum = [0, 0, 0];

        for (let i = 0; i < vertex.triangleIndices.length; i++) {
            const triangle = triangleObjects[vertex.triangleIndices[i]];
            normalSum[0] += triangle.normal[0];
            normalSum[1] += triangle.normal[1];
            normalSum[2] += triangle.normal[2];
        }

        vertex.normal = normalizeVector(normalSum);
    }

    // Step 5: Apply Gram-Schmidt orthogonalization to analytical tangents (prioritizing normal)
    for (let vertexIndex = 0; vertexIndex < vertexObjects.length; vertexIndex++) {
        const vertex = vertexObjects[vertexIndex];
        vertex.tangent = gramSchmidtOrthogonalize(vertex.analyticalTangent, vertex.normal);
    }

    // Step 6: Flatten data into typed arrays for WebGL
    const vertexCount = vertexObjects.length;
    const triangleCount = triangleObjects.length;

    const vertices = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const texCoords = new Float32Array(vertexCount * 2);
    const tangents = new Float32Array(vertexCount * 3);
    const indices = new Uint16Array(triangleCount * 3);

    for (let i = 0; i < vertexCount; i++) {
        vertices[i * 3 + 0] = vertexObjects[i].position[0];
        vertices[i * 3 + 1] = vertexObjects[i].position[1];
        vertices[i * 3 + 2] = vertexObjects[i].position[2];

        normals[i * 3 + 0] = vertexObjects[i].normal[0];
        normals[i * 3 + 1] = vertexObjects[i].normal[1];
        normals[i * 3 + 2] = vertexObjects[i].normal[2];

        texCoords[i * 2 + 0] = vertexObjects[i].texCoord[0];
        texCoords[i * 2 + 1] = vertexObjects[i].texCoord[1];

        tangents[i * 3 + 0] = vertexObjects[i].tangent[0];
        tangents[i * 3 + 1] = vertexObjects[i].tangent[1];
        tangents[i * 3 + 2] = vertexObjects[i].tangent[2];
    }

    for (let i = 0; i < triangleCount; i++) {
        indices[i * 3 + 0] = triangleObjects[i].v0;
        indices[i * 3 + 1] = triangleObjects[i].v1;
        indices[i * 3 + 2] = triangleObjects[i].v2;
    }

    return { vertices, normals, texCoords, tangents, indices };
}

/**
 * Model constructor — represents a textured surface for WebGL rendering
 *
 * Stores vertex positions, normals, texture coordinates, tangents, and indices.
 * Supports three textures: diffuse, specular, and normal map.
 *
 * @param {string} name - Identifier for this model
 */
function Model(name) {
    this.name = name;

    // Vertex attribute buffers
    this.iVertexBuffer = gl.createBuffer();
    this.iNormalBuffer = gl.createBuffer();
    this.iTexCoordsBuffer = gl.createBuffer();
    this.iTangentBuffer = gl.createBuffer();
    this.iIndexBuffer = gl.createBuffer();

    this.indexCount = 0;

    // Texture IDs
    this.idTextureDiffuse = null;
    this.idTextureSpecular = null;
    this.idTextureNormal = null;

    /**
     * Upload mesh data to GPU buffers
     *
     * @param {Float32Array} vertices - Vertex positions
     * @param {Float32Array} normals - Vertex normals
     * @param {Float32Array} texCoords - Texture coordinates
     * @param {Float32Array} tangents - Tangent vectors
     * @param {Uint16Array} indices - Triangle indices
     */
    this.BufferData = function(vertices, normals, texCoords, tangents, indices) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordsBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTangentBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, tangents, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

        this.indexCount = indices.length;
    };

    /**
     * Draw the model using indexed triangles with textures
     */
    this.Draw = function() {
        // Bind textures to texture units
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.idTextureDiffuse);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.idTextureSpecular);

        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, this.idTextureNormal);

        // Vertex position attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);

        // Vertex normal attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.vertexAttribPointer(shProgram.iAttribNormal, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribNormal);

        // Texture coordinate attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordsBuffer);
        gl.vertexAttribPointer(shProgram.iAttribTexCoord, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribTexCoord);

        // Tangent attribute
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTangentBuffer);
        gl.vertexAttribPointer(shProgram.iAttribTangent, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribTangent);

        // Draw indexed triangles
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    };
}
