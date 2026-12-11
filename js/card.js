/**
 * card.js
 * Builds a physically detailed 3D Smart Bank ATM Debit Card with
 * rounded beveled geometry, metallic core, EMV gold chip, contactless badge,
 * front/back procedural textures, and magnetic stripe.
 */

import * as THREE from 'three';

/**
 * Creates a rounded rectangle THREE.Shape centered at (0, 0).
 * @param {number} width
 * @param {number} height
 * @param {number} radius
 * @returns {THREE.Shape}
 */
function createRoundedRectShape(width, height, radius) {
    const shape = new THREE.Shape();
    const x = -width / 2;
    const y = -height / 2;

    shape.moveTo(x + radius, y);
    shape.lineTo(x + width - radius, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + radius);
    shape.lineTo(x + width, y + height - radius);
    shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    shape.lineTo(x + radius, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - radius);
    shape.lineTo(x, y + radius);
    shape.quadraticCurveTo(x, y, x + radius, y);

    return shape;
}

/**
 * Generates normalized planar UVs for a ShapeGeometry centered at (0, 0).
 * @param {THREE.BufferGeometry} geometry
 * @param {number} width
 * @param {number} height
 */
function applyPlanarUVs(geometry, width, height) {
    const pos = geometry.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = (pos.getX(i) + width / 2) / width;
        uvs[i * 2 + 1] = (pos.getY(i) + height / 2) / height;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Draws the front face of the Smart Bank card onto a CanvasTexture.
 */
function createCardFrontTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 484;
    const ctx = canvas.getContext('2d');

    // Deep navy-to-royal metallic gradient
    const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bg.addColorStop(0, '#05152c');
    bg.addColorStop(0.55, '#0a3161');
    bg.addColorStop(1, '#0284c7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle geometric security waves
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.arc(640, 420, 120 + i * 32, Math.PI, Math.PI * 1.68);
        ctx.stroke();
    }
    ctx.restore();

    // Subtle diagonal sheen band
    const sheen = ctx.createLinearGradient(120, 0, 540, canvas.height);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Smart Bank Logo Emblem
    ctx.save();
    ctx.translate(64, 62);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(22, 0);
    ctx.lineTo(0, 22);
    ctx.lineTo(-22, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bank Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SMART BANK', 102, 72);

    ctx.fillStyle = '#93c5fd';
    ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('PLATINUM DEBIT', 104, 96);

    // Contactless NFC Icon (top right)
    ctx.save();
    ctx.translate(690, 74);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (let r = 8; r <= 24; r += 8) {
        ctx.beginPath();
        ctx.arc(0, 0, r, -0.75, 0.75);
        ctx.stroke();
    }
    ctx.restore();

    // Masked Card Number
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 34px "Consolas", "Courier New", monospace';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 4;
    ctx.fillText('4532   ••••   ••••   8914', 56, 316);
    ctx.shadowBlur = 0;

    // Valid Thru & Cardholder
    ctx.fillStyle = '#93c5fd';
    ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText('VALID THRU', 56, 370);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 21px "Consolas", monospace';
    ctx.fillText('12/29', 150, 372);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('DEMO USER', 56, 424);

    // Card Network Badge (right bottom)
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(668, 412, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(696, 412, 22, 0, Math.PI * 2);
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

/**
 * Draws the back face (magnetic stripe, signature strip, CVV) onto a CanvasTexture.
 */
function createCardBackTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 484;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0b1e3b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Magnetic Stripe
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 56, canvas.width, 84);

    // Signature panel
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(42, 185, 470, 64);

    // Subtle wavy lines on signature strip
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    for (let y = 195; y <= 240; y += 9) {
        ctx.beginPath();
        ctx.moveTo(46, y);
        ctx.lineTo(506, y);
        ctx.stroke();
    }

    // CVV Box
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(524, 185, 96, 64);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 700 24px "Consolas", monospace';
    ctx.fillText('842', 548, 226);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 14px "Segoe UI", Arial, sans-serif';
    ctx.fillText('AUTHORIZED SIGNATURE - NOT VALID UNLESS SIGNED', 42, 272);
    ctx.fillText('SMART BANK 24x7 SIMULATION CARD  •  DEMO TERMINAL USE ONLY', 42, 420);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

/**
 * Creates gold EMV chip contact pad texture.
 */
function createChipTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 160, 128);
    grad.addColorStop(0, '#f3d17a');
    grad.addColorStop(0.5, '#d4af37');
    grad.addColorStop(1, '#b8860b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 160, 128);

    ctx.strokeStyle = '#5c4308';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 140, 108);
    ctx.beginPath();
    ctx.moveTo(56, 10);
    ctx.lineTo(56, 118);
    ctx.moveTo(104, 10);
    ctx.lineTo(104, 118);
    ctx.moveTo(10, 46);
    ctx.lineTo(56, 46);
    ctx.moveTo(10, 82);
    ctx.lineTo(56, 82);
    ctx.moveTo(104, 46);
    ctx.lineTo(150, 46);
    ctx.moveTo(104, 82);
    ctx.lineTo(150, 82);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/**
 * Builds and returns the complete 3D ATM card group.
 * Card faces +Y when lying flat in the reader (`rotation.x = -Math.PI / 2`),
 * or faces +Z in its local coordinate system.
 * @returns {THREE.Group}
 */
export function createAtmCard() {
    const cardGroup = new THREE.Group();
    cardGroup.name = 'atm-card-group';

    const cardWidth = 0.195;
    const cardHeight = 0.123;
    const cornerRadius = 0.011;
    const coreThickness = 0.0036;

    const shape = createRoundedRectShape(cardWidth, cardHeight, cornerRadius);

    // Metallic bevelled edge core
    const coreGeo = new THREE.ExtrudeGeometry(shape, {
        depth: coreThickness,
        bevelEnabled: true,
        bevelThickness: 0.0008,
        bevelSize: 0.0008,
        bevelSegments: 2,
        curveSegments: 12
    });
    coreGeo.center();

    const coreMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a5f,
        metalness: 0.72,
        roughness: 0.25
    });

    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    coreMesh.userData.interactiveType = 'card';
    cardGroup.add(coreMesh);

    // Front face plate
    const faceGeo = new THREE.ShapeGeometry(shape, 12);
    applyPlanarUVs(faceGeo, cardWidth, cardHeight);

    const frontMat = new THREE.MeshStandardMaterial({
        map: createCardFrontTexture(),
        metalness: 0.35,
        roughness: 0.22
    });
    const frontFace = new THREE.Mesh(faceGeo, frontMat);
    frontFace.position.z = coreThickness / 2 + 0.00095;
    frontFace.userData.interactiveType = 'card';
    cardGroup.add(frontFace);

    // Back face plate (rotated 180 deg around Y so UVs aren't mirrored)
    const backGeo = new THREE.ShapeGeometry(shape, 12);
    applyPlanarUVs(backGeo, cardWidth, cardHeight);

    const backMat = new THREE.MeshStandardMaterial({
        map: createCardBackTexture(),
        metalness: 0.25,
        roughness: 0.32
    });
    const backFace = new THREE.Mesh(backGeo, backMat);
    backFace.rotation.y = Math.PI;
    backFace.position.z = -(coreThickness / 2 + 0.00095);
    backFace.userData.interactiveType = 'card';
    cardGroup.add(backFace);

    // Raised Gold EMV Chip
    const chipShape = createRoundedRectShape(0.032, 0.025, 0.004);
    const chipGeo = new THREE.ExtrudeGeometry(chipShape, {
        depth: 0.0008,
        bevelEnabled: true,
        bevelThickness: 0.0004,
        bevelSize: 0.0004,
        bevelSegments: 2
    });
    chipGeo.center();
    applyPlanarUVs(chipGeo, 0.032, 0.025);

    const chipMat = new THREE.MeshStandardMaterial({
        map: createChipTexture(),
        metalness: 0.88,
        roughness: 0.18
    });
    const chipMesh = new THREE.Mesh(chipGeo, chipMat);
    chipMesh.position.set(-0.052, 0.008, coreThickness / 2 + 0.0014);
    chipMesh.userData.interactiveType = 'card';
    cardGroup.add(chipMesh);

    return cardGroup;
}
