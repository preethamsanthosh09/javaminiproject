/**
 * keypad.js
 * Builds the 3D physical Encrypting PIN Pad (EPP) with stainless steel
 * privacy shield, 12 individually modeled beveled keys (1-9, C, 0, E),
 * tactile Braille dot on '5', and click/keyboard feedback.
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const KEY_LAYOUT = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['C', '0', 'E']
];

/**
 * Creates a crisp CanvasTexture for an individual keypad keycap.
 * @param {string} label
 * @returns {THREE.CanvasTexture}
 */
function createKeyCapTexture(label) {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');

    // Brushed metallic key background
    const grad = ctx.createLinearGradient(0, 0, 160, 160);
    if (label === 'C') {
        grad.addColorStop(0, '#332424');
        grad.addColorStop(1, '#1e1616');
    } else if (label === 'E') {
        grad.addColorStop(0, '#183428');
        grad.addColorStop(1, '#10221a');
    } else {
        grad.addColorStop(0, '#3a4659');
        grad.addColorStop(1, '#222b38');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 160, 160);

    // Subtle hairline brushed grain
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 160; y += 3) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(160, y);
        ctx.stroke();
    }

    // Inner bevel highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 144, 144);

    // Color-coded indicator bar on C (Cancel/Clear) and E (Enter)
    if (label === 'C') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(24, 122, 112, 12);
    } else if (label === 'E') {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(24, 122, 112, 12);
    }

    // Key Label
    ctx.fillStyle = label === 'C' ? '#fde68a' : label === 'E' ? '#bbf7d0' : '#f8fafc';
    ctx.font = '700 66px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const yOffset = label === 'C' || label === 'E' ? 68 : 78;
    ctx.fillText(label, 80, yOffset);

    // Sub-label on C and E
    if (label === 'C' || label === 'E') {
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '700 15px "Segoe UI", Arial, sans-serif';
        ctx.fillText(label === 'C' ? 'CLEAR' : 'ENTER', 80, 108);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

export class AtmKeypad {
    constructor() {
        this.group = new THREE.Group();
        this.group.name = 'atm-keypad-assembly';
        this.buttons = [];
        this.buttonMap = new Map();
        this.onKeyInput = null;
        this.animations = null;

        this._buildGeometry();
    }

    _buildGeometry() {
        const trayMat = new THREE.MeshStandardMaterial({
            color: 0x1a2230,
            metalness: 0.78,
            roughness: 0.32
        });

        const steelShieldMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            metalness: 0.85,
            roughness: 0.25
        });

        // Recessed keypad base tray
        const trayGeo = new RoundedBoxGeometry(0.38, 0.41, 0.028, 3, 0.008);
        const trayMesh = new THREE.Mesh(trayGeo, trayMat);
        trayMesh.castShadow = true;
        trayMesh.receiveShadow = true;
        this.group.add(trayMesh);

        // Inner dark bezel well
        const wellGeo = new RoundedBoxGeometry(0.32, 0.35, 0.014, 2, 0.005);
        const wellMat = new THREE.MeshStandardMaterial({
            color: 0x0b1018,
            metalness: 0.4,
            roughness: 0.6
        });
        const wellMesh = new THREE.Mesh(wellGeo, wellMat);
        wellMesh.position.z = 0.011;
        wellMesh.receiveShadow = true;
        this.group.add(wellMesh);

        // Brushed stainless steel PIN privacy shield (left, right, top rim)
        const sideWingGeo = new RoundedBoxGeometry(0.016, 0.39, 0.068, 2, 0.004);
        const leftWing = new THREE.Mesh(sideWingGeo, steelShieldMat);
        leftWing.position.set(-0.184, 0, 0.032);
        leftWing.castShadow = true;
        leftWing.receiveShadow = true;
        this.group.add(leftWing);

        const rightWing = new THREE.Mesh(sideWingGeo, steelShieldMat);
        rightWing.position.set(0.184, 0, 0.032);
        rightWing.castShadow = true;
        rightWing.receiveShadow = true;
        this.group.add(rightWing);

        const topShieldGeo = new RoundedBoxGeometry(0.384, 0.018, 0.068, 2, 0.004);
        const topShield = new THREE.Mesh(topShieldGeo, steelShieldMat);
        topShield.position.set(0, 0.194, 0.032);
        topShield.castShadow = true;
        topShield.receiveShadow = true;
        this.group.add(topShield);

        // Individually modeled 4x3 physical keys
        const keyWidth = 0.076;
        const keyHeight = 0.064;
        const keyDepth = 0.022;
        const gapX = 0.092;
        const gapY = 0.078;

        const keyGeo = new RoundedBoxGeometry(keyWidth, keyHeight, keyDepth, 3, 0.006);
        const capFaceGeo = new THREE.PlaneGeometry(keyWidth * 0.86, keyHeight * 0.86);
        const keyBodyMat = new THREE.MeshStandardMaterial({
            color: 0x1a2332,
            metalness: 0.72,
            roughness: 0.3
        });

        for (let row = 0; row < KEY_LAYOUT.length; row++) {
            for (let col = 0; col < KEY_LAYOUT[row].length; col++) {
                const label = KEY_LAYOUT[row][col];
                const capMat = new THREE.MeshStandardMaterial({
                    map: createKeyCapTexture(label),
                    metalness: 0.35,
                    roughness: 0.28,
                    emissive: label === 'E' ? 0x16a34a : label === 'C' ? 0xd97706 : 0x38bdf8,
                    emissiveIntensity: 0.04
                });

                const btnMesh = new THREE.Mesh(keyGeo, keyBodyMat);
                const posX = (col - 1) * gapX;
                const posY = (1.5 - row) * gapY - 0.006;
                const posZ = 0.024;

                btnMesh.position.set(posX, posY, posZ);
                btnMesh.castShadow = true;
                btnMesh.receiveShadow = true;
                btnMesh.userData = {
                    interactiveType: 'keypad',
                    key: label,
                    baseZ: posZ,
                    baseEmissive: 0.04
                };

                const capFace = new THREE.Mesh(capFaceGeo, capMat);
                capFace.position.z = keyDepth / 2 + 0.0006;
                capFace.userData = { interactiveType: 'keypad', key: label };
                btnMesh.add(capFace);

                // Also reference capMat on btnMesh for emissive pulse on press
                btnMesh.userData.capMaterial = capMat;

                // Add subtle raised tactile pip on key '5'
                if (label === '5') {
                    const pipGeo = new THREE.SphereGeometry(0.0038, 10, 10);
                    const pipMat = new THREE.MeshStandardMaterial({
                        color: 0xe2e8f0,
                        metalness: 0.6,
                        roughness: 0.25
                    });
                    const pip = new THREE.Mesh(pipGeo, pipMat);
                    pip.position.set(0, -0.02, keyDepth / 2 + 0.0014);
                    pip.userData = { interactiveType: 'keypad', key: label };
                    btnMesh.add(pip);
                }

                this.group.add(btnMesh);
                this.buttons.push(btnMesh);
                this.buttonMap.set(label, btnMesh);
            }
        }
    }

    /**
     * Triggers key press animation and notifies listener.
     * @param {string} key
     */
    triggerKey(key) {
        const normalized = String(key).toUpperCase();
        const mesh = this.buttonMap.get(normalized);
        if (!mesh) return;

        if (this.animations) {
            this.animations.animateKeypadButton(mesh);
        }

        if (typeof this.onKeyInput === 'function') {
            this.onKeyInput(normalized);
        }
    }
}
