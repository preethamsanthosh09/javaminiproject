/**
 * atm-model.js
 * Constructs the photorealistic 3D Smart Bank ATM machine and its
 * dark modern bank lobby environment with floor reflections,
 * procedural PBR textures, security camera, speaker grilles, card reader,
 * cash dispenser shutter & fictional simulation notes, and thermal receipt printer.
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createAtmCard } from './card.js';
import { AtmKeypad } from './keypad.js';

/**
 * Generates a subtle brushed stainless steel diffuse + roughness map.
 */
function createBrushedMetalTexture(baseHex = '#6e7b8b', contrast = 18) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y++) {
        const delta = Math.floor((Math.random() - 0.5) * contrast);
        ctx.fillStyle = delta > 0
            ? `rgba(255,255,255,${delta / 255})`
            : `rgba(0,0,0,${-delta / 255})`;
        ctx.fillRect(0, y, 512, 1);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/**
 * Generates a fine powder-coated graphite texture for the main ATM cabinet.
 */
function createGraphiteTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1b2432';
    ctx.fillRect(0, 0, 256, 256);

    const img = ctx.getImageData(0, 0, 256, 256);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
        const grain = (Math.random() - 0.5) * 10;
        data[i] = Math.max(0, Math.min(255, data[i] + grain));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain));
    }
    ctx.putImageData(img, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 4);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/**
 * Generates dark slate tile floor texture for the modern bank interior.
 */
function createFloorTileTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0c1320';
    ctx.fillRect(0, 0, 512, 512);

    // Tile grid (2x2 per repeat)
    const tiles = 2;
    const size = 512 / tiles;
    for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
            const shade = (r + c) % 2 === 0 ? '#101929' : '#0d1523';
            ctx.fillStyle = shade;
            ctx.fillRect(c * size + 2, r * size + 2, size - 4, size - 4);

            // Subtle stone sheen flecks
            for (let s = 0; s < 60; s++) {
                ctx.fillStyle = `rgba(148, 163, 184, ${Math.random() * 0.035})`;
                ctx.fillRect(
                    c * size + Math.random() * size,
                    r * size + Math.random() * size,
                    3,
                    2
                );
            }
        }
    }

    // Grout lines
    ctx.strokeStyle = '#050911';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 512, 512);
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
}

/**
 * Creates the illuminated SMART BANK header signage CanvasTexture.
 */
function createHeaderSignTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 220;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 1024, 220);
    grad.addColorStop(0, '#04142b');
    grad.addColorStop(0.5, '#072a57');
    grad.addColorStop(1, '#04142b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 220);

    // Glowing top and bottom cyan bars
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, 1024, 10);
    ctx.fillRect(0, 210, 1024, 10);

    // Emblem
    ctx.save();
    ctx.translate(120, 110);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(44, 0);
    ctx.lineTo(0, 44);
    ctx.lineTo(-44, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bank wordmark
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 72px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SMART BANK', 196, 124);

    // 24x7 ATM pill on right
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.roundRect(756, 66, 210, 88, 18);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('24×7 ATM', 861, 123);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

/**
 * Creates a contactless NFC symbol CanvasTexture.
 */
function createNfcPadTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0b1628';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 228, 228);

    // Contactless waves
    ctx.save();
    ctx.translate(92, 118);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    for (let r = 20; r <= 68; r += 22) {
        ctx.beginPath();
        ctx.arc(0, 0, r, -0.78, 0.78);
        ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NFC TAP', 128, 216);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Creates a fictional Indian simulation currency note texture.
 * Intentionally stylized and labeled as educational simulation currency.
 * @param {number} denomination - 500 | 200 | 100
 */
function createSimulationNoteTexture(denomination = 500) {
    const palettes = {
        500: { bg1: '#575b4f', bg2: '#7a7e6f', accent: '#c9d1b8', badge: '#374151' },
        200: { bg1: '#b86b1b', bg2: '#e29838', accent: '#fde68a', badge: '#92400e' },
        100: { bg1: '#5b4b8a', bg2: '#8974b8', accent: '#ddd6fe', badge: '#4c1d95' }
    };
    const pal = palettes[denomination] || palettes[500];

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 512, 240);
    grad.addColorStop(0, pal.bg1);
    grad.addColorStop(0.55, pal.bg2);
    grad.addColorStop(1, pal.bg1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 240);

    // Decorative border
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 488, 216);

    // Geometric motif (non-currency educational emblem)
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(130, 120, 62, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(130, 74);
    ctx.lineTo(176, 120);
    ctx.lineTo(130, 166);
    ctx.lineTo(84, 120);
    ctx.closePath();
    ctx.fill();

    // Header
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SMART BANK SIMULATION CURRENCY', 34, 42);

    // Denomination
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 68px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`₹${denomination}`, 250, 134);

    // Specimen watermark
    ctx.fillStyle = pal.badge;
    ctx.fillRect(250, 152, 224, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SPECIMEN • EDUCATIONAL USE', 262, 172);

    ctx.fillStyle = pal.accent;
    ctx.font = '600 13px "Consolas", monospace';
    ctx.fillText(`SB-SIM-${denomination}-004812`, 34, 210);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Generates dynamic thermal paper receipt CanvasTexture.
 */
function drawReceiptCanvas(canvas, receipt) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    // Warm thermal paper base
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper grain
    ctx.fillStyle = '#e2e8f0';
    for (let y = 0; y < h; y += 6) {
        ctx.fillRect(0, y, w, 1);
    }

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '800 26px "Consolas", monospace';
    ctx.fillText('SMART BANK ATM', w / 2, 46);

    ctx.font = '600 15px "Consolas", monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText(receipt.branchName || 'SMART BANK MAIN CAMPUS', w / 2, 74);
    ctx.fillText(`ATM ID: ${receipt.atmId || 'SB-ATM-0104'}`, w / 2, 98);

    // Divider
    ctx.strokeStyle = '#64748b';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 122);
    ctx.lineTo(w - 28, 122);
    ctx.stroke();
    ctx.setLineDash([]);

    const rows = [
        ['DATE', receipt.dateStr],
        ['TIME', receipt.timeStr],
        ['REF NO', receipt.receiptNo],
        ['CARD', receipt.maskedCard],
        ['ACCT', receipt.accountNumber],
        ['TXN TYPE', receipt.type],
        ['AMOUNT', receipt.amount != null ? `INR ${Number(receipt.amount).toLocaleString('en-IN')}.00` : 'N/A'],
        ['AVAIL BAL', `INR ${Number(receipt.balanceAfter).toLocaleString('en-IN')}.00`],
        ['STATUS', receipt.status]
    ];

    ctx.textAlign = 'left';
    let y = 160;
    for (const [label, value] of rows) {
        ctx.fillStyle = '#475569';
        ctx.font = '700 16px "Consolas", monospace';
        ctx.fillText(label, 30, y);

        ctx.textAlign = 'right';
        ctx.fillStyle = label === 'STATUS' ? '#047857' : '#0f172a';
        ctx.font = '700 16px "Consolas", monospace';
        ctx.fillText(String(value), w - 30, y);
        ctx.textAlign = 'left';
        y += 38;
    }

    ctx.strokeStyle = '#64748b';
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(28, y + 6);
    ctx.lineTo(w - 28, y + 6);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.font = '600 15px "Consolas", monospace';
    ctx.fillText('THANK YOU FOR BANKING', w / 2, y + 40);
    ctx.fillText('WITH SMART BANK', w / 2, y + 64);

    // Sawtooth tear bottom edge
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
        ctx.lineTo(x, h - (x % 32 === 0 ? 12 : 2));
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
}

export class AtmModel {
    /**
     * @param {THREE.Scene} scene
     * @param {THREE.WebGLRenderer} renderer
     * @param {THREE.CanvasTexture} screenTexture
     */
    constructor(scene, renderer, screenTexture) {
        this.scene = scene;
        this.renderer = renderer;
        this.screenTexture = screenTexture;

        this.atmRoot = new THREE.Group();
        this.atmRoot.name = 'smart-bank-atm';
        this.scene.add(this.atmRoot);

        this.keypad = new AtmKeypad();
        this.parts = {};
        this.noteTextures = {
            500: createSimulationNoteTexture(500),
            200: createSimulationNoteTexture(200),
            100: createSimulationNoteTexture(100)
        };

        this.receiptCanvas = document.createElement('canvas');
        this.receiptCanvas.width = 420;
        this.receiptCanvas.height = 600;
        this.receiptTexture = new THREE.CanvasTexture(this.receiptCanvas);
        this.receiptTexture.colorSpace = THREE.SRGBColorSpace;
        this.receiptTexture.anisotropy = 4;

        this._setupEnvironment();
        this._setupLighting();
        this._buildAtmCabinet();
        this._buildHeaderSign();
        this._buildUpperScreenBay();
        this._buildMidConsoleFascia();
        this._buildKeypadDeck();
        this._buildCashDispenser();
        this._buildCardAndReceiptAssets();
    }

    /**
     * Builds the dark modern bank interior, reflective tiled floor,
     * studio PMREM environment, and architectural cove-lit backdrop.
     */
    _setupEnvironment() {
        this.scene.background = new THREE.Color(0x070d18);
        this.scene.fog = new THREE.FogExp2(0x070d18, 0.058);

        // Metallic reflections via PMREM RoomEnvironment
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.58;
        pmrem.dispose();

        // Subtle floor reflector underneath semi-transparent dark slate tile layer
        const reflector = new Reflector(new THREE.CircleGeometry(14, 64), {
            clipBias: 0.003,
            textureWidth: 512,
            textureHeight: 512,
            color: 0x3b4d68
        });
        reflector.rotation.x = -Math.PI / 2;
        reflector.position.y = -0.002;
        this.scene.add(reflector);

        const floorTileMat = new THREE.MeshStandardMaterial({
            map: createFloorTileTexture(),
            roughness: 0.32,
            metalness: 0.25,
            transparent: true,
            opacity: 0.84
        });
        const floorPlane = new THREE.Mesh(new THREE.CircleGeometry(16, 64), floorTileMat);
        floorPlane.rotation.x = -Math.PI / 2;
        floorPlane.position.y = 0;
        floorPlane.receiveShadow = true;
        this.scene.add(floorPlane);

        // Brushed rubber & steel standing mat in front of ATM
        const matFrame = new THREE.Mesh(
            new RoundedBoxGeometry(1.72, 0.014, 1.05, 2, 0.006),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 })
        );
        matFrame.position.set(0, 0.007, 1.28);
        matFrame.receiveShadow = true;
        this.scene.add(matFrame);

        const matInner = new THREE.Mesh(
            new RoundedBoxGeometry(1.62, 0.016, 0.95, 2, 0.005),
            new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.9, metalness: 0.1 })
        );
        matInner.position.set(0, 0.008, 1.28);
        matInner.receiveShadow = true;
        this.scene.add(matInner);

        // Dark architectural bank backdrop wall behind the ATM
        const backWall = new THREE.Mesh(
            new THREE.BoxGeometry(14, 6.5, 0.25),
            new THREE.MeshStandardMaterial({ color: 0x0b1322, roughness: 0.78, metalness: 0.2 })
        );
        backWall.position.set(0, 3.25, -1.65);
        backWall.receiveShadow = true;
        this.scene.add(backWall);

        // Architectural vertical brushed-metal wall ribs & blue cove LED strips
        const ribMat = new THREE.MeshStandardMaterial({
            color: 0x162133,
            metalness: 0.65,
            roughness: 0.35
        });
        const coveGlowMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 1.5
        });

        for (const xPos of [-2.4, -1.35, 1.35, 2.4]) {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.14), ribMat);
            pillar.position.set(xPos, 3.1, -1.48);
            pillar.receiveShadow = true;
            this.scene.add(pillar);

            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 5.4, 0.04), coveGlowMat);
            strip.position.set(xPos + (xPos < 0 ? 0.17 : -0.17), 2.9, -1.46);
            this.scene.add(strip);
        }
    }

    /**
     * Studio + architectural banking lobby lighting with soft shadows.
     */
    _setupLighting() {
        const ambient = new THREE.AmbientLight(0xdbeafe, 0.45);
        this.scene.add(ambient);

        const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.65);
        this.scene.add(hemi);

        // Primary key spotlight from front-upper-right
        const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.3);
        keyLight.position.set(3.4, 6.2, 3.8);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = 16;
        keyLight.shadow.camera.left = -2.8;
        keyLight.shadow.camera.right = 2.8;
        keyLight.shadow.camera.top = 4.2;
        keyLight.shadow.camera.bottom = -1.0;
        keyLight.shadow.bias = -0.0005;
        this.scene.add(keyLight);

        // Cool rim light from upper-left rear to sculpt metallic bevels
        const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
        rimLight.position.set(-3.4, 3.8, -2.2);
        this.scene.add(rimLight);

        // Soft front fill light so keypad & lower vault remain readable
        const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.85);
        fillLight.position.set(-2.2, 2.2, 3.8);
        this.scene.add(fillLight);

        // Subtle screen glow pool (positioned forward/below to avoid mirror hotspot on glass)
        const screenGlow = new THREE.PointLight(0x38bdf8, 0.35, 2.2);
        screenGlow.position.set(0, 1.85, 1.35);
        this.scene.add(screenGlow);
    }

    /**
     * Builds the main multi-tiered metallic ATM cabinet, plinth, vault door, and rear vents.
     */
    _buildAtmCabinet() {
        const brushedTex = createBrushedMetalTexture('#64748b', 20);
        const graphiteTex = createGraphiteTexture();

        this.materials = {
            graphite: new THREE.MeshStandardMaterial({
                map: graphiteTex,
                color: 0x334155,
                metalness: 0.64,
                roughness: 0.38
            }),
            brushedSteel: new THREE.MeshStandardMaterial({
                map: brushedTex,
                color: 0x94a3b8,
                metalness: 0.84,
                roughness: 0.26
            }),
            darkTrim: new THREE.MeshStandardMaterial({
                color: 0x0b111c,
                metalness: 0.45,
                roughness: 0.48
            }),
            accentBlue: new THREE.MeshStandardMaterial({
                color: 0x0284c7,
                emissive: 0x0369a1,
                emissiveIntensity: 0.7,
                metalness: 0.4,
                roughness: 0.25
            })
        };

        // Base plinth (y: 0 -> 0.14)
        const plinth = new THREE.Mesh(
            new RoundedBoxGeometry(1.48, 0.14, 1.38, 3, 0.018),
            this.materials.darkTrim
        );
        plinth.position.set(0, 0.07, 0);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        this.atmRoot.add(plinth);

        // Brushed steel front kickplate accent
        const kickPlate = new THREE.Mesh(
            new RoundedBoxGeometry(1.32, 0.055, 0.03, 2, 0.008),
            this.materials.brushedSteel
        );
        kickPlate.position.set(0, 0.065, 0.685);
        this.atmRoot.add(kickPlate);

        // Lower armored vault cabinet (y: 0.14 -> 1.46)
        const lowerCabinet = new THREE.Mesh(
            new RoundedBoxGeometry(1.40, 1.34, 1.28, 4, 0.035),
            this.materials.graphite
        );
        lowerCabinet.position.set(0, 0.80, 0);
        lowerCabinet.castShadow = true;
        lowerCabinet.receiveShadow = true;
        this.atmRoot.add(lowerCabinet);

        // Lower vault door panel outline & metallic bevel trim
        const vaultDoor = new THREE.Mesh(
            new RoundedBoxGeometry(1.16, 1.12, 0.036, 3, 0.016),
            this.materials.graphite
        );
        vaultDoor.position.set(0, 0.78, 0.632);
        vaultDoor.castShadow = true;
        vaultDoor.receiveShadow = true;
        this.atmRoot.add(vaultDoor);

        // Vertical brushed stainless accent rails on left & right flanks
        for (const side of [-1, 1]) {
            const rail = new THREE.Mesh(
                new RoundedBoxGeometry(0.055, 2.74, 0.08, 3, 0.015),
                this.materials.brushedSteel
            );
            rail.position.set(side * 0.675, 1.52, 0.61);
            rail.castShadow = true;
            rail.receiveShadow = true;
            this.atmRoot.add(rail);

            // Subtle blue ambient edge light strip inside side rail
            const glowLine = new THREE.Mesh(
                new THREE.BoxGeometry(0.012, 2.42, 0.02),
                this.materials.accentBlue
            );
            glowLine.position.set(side * 0.642, 1.52, 0.635);
            this.atmRoot.add(glowLine);
        }

        // Upper main chassis behind screen & mid console (y: 1.44 -> 2.94)
        const upperCabinet = new THREE.Mesh(
            new RoundedBoxGeometry(1.40, 1.52, 1.16, 4, 0.035),
            this.materials.graphite
        );
        upperCabinet.position.set(0, 2.20, -0.05);
        upperCabinet.castShadow = true;
        upperCabinet.receiveShadow = true;
        this.atmRoot.add(upperCabinet);

        // Sloped ergonomic mid-deck profile (y: 1.44 -> 1.82, protruding to z = 0.86)
        const deckShape = new THREE.Shape();
        deckShape.moveTo(0.45, 1.44);
        deckShape.lineTo(0.86, 1.44);
        deckShape.lineTo(0.86, 1.52);
        deckShape.lineTo(0.58, 1.84);
        deckShape.lineTo(0.45, 1.84);
        deckShape.closePath();

        const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
            depth: 1.24,
            bevelEnabled: true,
            bevelThickness: 0.014,
            bevelSize: 0.014,
            bevelSegments: 3
        });
        // Extrude is along +Z; rotate so profile lies in YZ and extrudes along X
        deckGeo.rotateY(Math.PI / 2);
        deckGeo.translate(-0.62, 0, 0);

        const deckMesh = new THREE.Mesh(deckGeo, this.materials.graphite);
        deckMesh.castShadow = true;
        deckMesh.receiveShadow = true;
        this.atmRoot.add(deckMesh);

        // Upper mid-fascia vertical bridge (y: 1.80 -> 2.04, z = 0.56)
        const fasciaBridge = new THREE.Mesh(
            new RoundedBoxGeometry(1.24, 0.24, 0.14, 3, 0.014),
            this.materials.darkTrim
        );
        fasciaBridge.position.set(0, 1.92, 0.55);
        fasciaBridge.castShadow = true;
        fasciaBridge.receiveShadow = true;
        this.atmRoot.add(fasciaBridge);

        // Rear ventilation louver grilles (for 360-degree realism)
        for (let i = 0; i < 6; i++) {
            const louver = new THREE.Mesh(
                new RoundedBoxGeometry(0.76, 0.026, 0.03, 2, 0.006),
                this.materials.darkTrim
            );
            louver.position.set(0, 0.56 + i * 0.06, -0.642);
            this.atmRoot.add(louver);
        }

        // Rear service panel & nameplate
        const rearPanel = new THREE.Mesh(
            new RoundedBoxGeometry(0.92, 0.65, 0.025, 2, 0.008),
            this.materials.brushedSteel
        );
        rearPanel.position.set(0, 1.85, -0.632);
        this.atmRoot.add(rearPanel);
    }

    /**
     * Builds the illuminated top Smart Bank header fascia (y: 2.94 -> 3.30).
     */
    _buildHeaderSign() {
        const headerHousing = new THREE.Mesh(
            new RoundedBoxGeometry(1.42, 0.36, 1.18, 4, 0.03),
            this.materials.graphite
        );
        headerHousing.position.set(0, 3.12, -0.02);
        headerHousing.castShadow = true;
        headerHousing.receiveShadow = true;
        this.atmRoot.add(headerHousing);

        // Chrome header bezel
        const bezel = new THREE.Mesh(
            new RoundedBoxGeometry(1.26, 0.27, 0.04, 3, 0.012),
            this.materials.brushedSteel
        );
        bezel.position.set(0, 3.12, 0.568);
        this.atmRoot.add(bezel);

        // Backlit acrylic sign
        const signTex = createHeaderSignTexture();
        const signMat = new THREE.MeshStandardMaterial({
            map: signTex,
            emissiveMap: signTex,
            emissive: 0xffffff,
            emissiveIntensity: 0.72,
            roughness: 0.15,
            metalness: 0.1
        });
        const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.20, 0.23), signMat);
        signMesh.position.set(0, 3.12, 0.591);
        this.atmRoot.add(signMesh);
    }

    /**
     * Builds the upper display privacy hood, security camera, speaker grilles,
     * brushed titanium bezel, and physically integrated 3D glass touchscreen.
     */
    _buildUpperScreenBay() {
        // Privacy side wings (left & right) using beveled ExtrudeGeometry
        const wingShape = new THREE.Shape();
        wingShape.moveTo(0.45, 2.02);
        wingShape.lineTo(0.76, 2.02);
        wingShape.lineTo(0.70, 2.90);
        wingShape.lineTo(0.45, 2.94);
        wingShape.closePath();

        const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
            depth: 0.045,
            bevelEnabled: true,
            bevelThickness: 0.008,
            bevelSize: 0.008,
            bevelSegments: 2
        });
        wingGeo.rotateY(Math.PI / 2);

        const leftWing = new THREE.Mesh(wingGeo, this.materials.graphite);
        leftWing.position.x = -0.62;
        leftWing.castShadow = true;
        leftWing.receiveShadow = true;
        this.atmRoot.add(leftWing);

        const rightWing = new THREE.Mesh(wingGeo, this.materials.graphite);
        rightWing.position.x = 0.575;
        rightWing.castShadow = true;
        rightWing.receiveShadow = true;
        this.atmRoot.add(rightWing);

        // Top overhanging canopy above screen
        const topCanopy = new THREE.Mesh(
            new RoundedBoxGeometry(1.24, 0.075, 0.28, 3, 0.014),
            this.materials.graphite
        );
        topCanopy.position.set(0, 2.91, 0.62);
        topCanopy.castShadow = true;
        this.atmRoot.add(topCanopy);

        // Security camera module centered under top canopy
        const camGroup = new THREE.Group();
        camGroup.position.set(0, 2.865, 0.69);

        const camBody = new THREE.Mesh(
            new THREE.CylinderGeometry(0.036, 0.042, 0.025, 24),
            this.materials.darkTrim
        );
        camGroup.add(camBody);

        const camDome = new THREE.Mesh(
            new THREE.SphereGeometry(0.028, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6),
            new THREE.MeshPhysicalMaterial({
                color: 0x05070b,
                metalness: 0.2,
                roughness: 0.05,
                clearcoat: 1.0
            })
        );
        camDome.rotation.x = Math.PI;
        camDome.position.y = -0.008;
        camGroup.add(camDome);

        const camLedMat = new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xef4444,
            emissiveIntensity: 1.0
        });
        const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 10), camLedMat);
        camLed.position.set(0.025, -0.012, 0.026);
        camGroup.add(camLed);
        this.parts.camLedMaterial = camLedMat;
        this.atmRoot.add(camGroup);

        // Speaker grilles flanking upper screen
        for (const side of [-1, 1]) {
            const grillePlate = new THREE.Mesh(
                new RoundedBoxGeometry(0.11, 0.046, 0.018, 2, 0.005),
                this.materials.brushedSteel
            );
            grillePlate.position.set(side * 0.44, 2.845, 0.56);
            this.atmRoot.add(grillePlate);

            for (let s = -3; s <= 3; s++) {
                const slot = new THREE.Mesh(
                    new THREE.BoxGeometry(0.006, 0.028, 0.008),
                    this.materials.darkTrim
                );
                slot.position.set(side * 0.44 + s * 0.012, 2.845, 0.569);
                this.atmRoot.add(slot);
            }
        }

        // Angled Touchscreen Assembly
        const screenGroup = new THREE.Group();
        screenGroup.position.set(0, 2.41, 0.545);
        screenGroup.rotation.x = -0.09; // ergonomic upward tilt

        // Outer metallic display frame
        const outerBezel = new THREE.Mesh(
            new RoundedBoxGeometry(1.04, 0.72, 0.045, 3, 0.014),
            this.materials.brushedSteel
        );
        outerBezel.castShadow = true;
        outerBezel.receiveShadow = true;
        screenGroup.add(outerBezel);

        // Inner piano-black glass bezel
        const innerBezel = new THREE.Mesh(
            new RoundedBoxGeometry(0.98, 0.66, 0.022, 3, 0.01),
            new THREE.MeshStandardMaterial({
                color: 0x05080f,
                metalness: 0.3,
                roughness: 0.14
            })
        );
        innerBezel.position.z = 0.016;
        screenGroup.add(innerBezel);

        // Active 3D Touchscreen surface (1024x675 CanvasTexture)
        const screenGeo = new THREE.PlaneGeometry(0.91, 0.60);
        const screenMat = new THREE.MeshStandardMaterial({
            map: this.screenTexture,
            emissiveMap: this.screenTexture,
            emissive: 0xffffff,
            emissiveIntensity: 0.92,
            roughness: 0.45,
            metalness: 0.02
        });
        const screenMesh = new THREE.Mesh(screenGeo, screenMat);
        screenMesh.position.z = 0.029;
        screenMesh.userData.interactiveType = 'screen';
        screenGroup.add(screenMesh);
        this.parts.screenMesh = screenMesh;

        // Protective anti-glare glass overlay plane for subtle edge sheen without hotspots
        const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.03,
            roughness: 0.32,
            metalness: 0.0,
            clearcoat: 0.25,
            clearcoatRoughness: 0.28,
            depthWrite: false
        });
        const glassMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.61), glassMat);
        glassMesh.position.z = 0.032;
        screenGroup.add(glassMesh);

        this.atmRoot.add(screenGroup);
    }

    /**
     * Builds the mid-fascia strip: Receipt Printer (left), NFC Pad (center),
     * and Illuminated Card Insertion Reader (right).
     */
    _buildMidConsoleFascia() {
        // 1) RECEIPT PRINTER MODULE (Left: x = -0.36, y = 1.92, z = 0.62)
        const printerPlate = new THREE.Mesh(
            new RoundedBoxGeometry(0.28, 0.13, 0.025, 3, 0.008),
            this.materials.brushedSteel
        );
        printerPlate.position.set(-0.36, 1.92, 0.622);
        this.atmRoot.add(printerPlate);

        const printerSlot = new THREE.Mesh(
            new RoundedBoxGeometry(0.19, 0.024, 0.03, 2, 0.004),
            new THREE.MeshStandardMaterial({ color: 0x030508, roughness: 0.8 })
        );
        printerSlot.position.set(-0.36, 1.91, 0.626);
        this.atmRoot.add(printerSlot);

        const receiptLedMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.6
        });
        const receiptLed = new THREE.Mesh(
            new RoundedBoxGeometry(0.055, 0.009, 0.012, 2, 0.003),
            receiptLedMat
        );
        receiptLed.position.set(-0.36, 1.946, 0.635);
        this.atmRoot.add(receiptLed);
        this.parts.receiptLedMaterial = receiptLedMat;

        // 2) CONTACTLESS NFC PAD (Center: x = 0, y = 1.92, z = 0.622)
        const nfcHousing = new THREE.Mesh(
            new RoundedBoxGeometry(0.15, 0.13, 0.022, 3, 0.008),
            this.materials.darkTrim
        );
        nfcHousing.position.set(0, 1.92, 0.622);
        this.atmRoot.add(nfcHousing);

        const nfcFace = new THREE.Mesh(
            new THREE.PlaneGeometry(0.12, 0.105),
            new THREE.MeshStandardMaterial({
                map: createNfcPadTexture(),
                emissiveMap: createNfcPadTexture(),
                emissive: 0x38bdf8,
                emissiveIntensity: 0.35,
                roughness: 0.2
            })
        );
        nfcFace.position.set(0, 1.92, 0.634);
        this.atmRoot.add(nfcFace);

        // 3) CARD INSERTION READER ASSEMBLY (Right: x = 0.36, y = 1.92, z = 0.622)
        const cardPlate = new THREE.Mesh(
            new RoundedBoxGeometry(0.28, 0.14, 0.025, 3, 0.008),
            this.materials.brushedSteel
        );
        cardPlate.position.set(0.36, 1.92, 0.622);
        this.atmRoot.add(cardPlate);

        // Contoured glowing translucent green card guide throat
        const throatMat = new THREE.MeshPhysicalMaterial({
            color: 0x10b981,
            emissive: 0x059669,
            emissiveIntensity: 0.75,
            roughness: 0.18,
            metalness: 0.1,
            transparent: true,
            opacity: 0.88
        });
        const throatBezel = new THREE.Mesh(
            new RoundedBoxGeometry(0.19, 0.056, 0.048, 3, 0.012),
            throatMat
        );
        throatBezel.position.set(0.36, 1.91, 0.642);
        throatBezel.userData.interactiveType = 'card-slot';
        this.atmRoot.add(throatBezel);

        // Dark card insertion mouth
        const cardMouth = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, 0.018, 0.055),
            new THREE.MeshStandardMaterial({ color: 0x020305, roughness: 0.9 })
        );
        cardMouth.position.set(0.36, 1.91, 0.645);
        cardMouth.userData.interactiveType = 'card-slot';
        this.atmRoot.add(cardMouth);

        // Animated Card LED status bar above slot
        const cardLedMat = new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x059669,
            emissiveIntensity: 1.2
        });
        const cardLed = new THREE.Mesh(
            new RoundedBoxGeometry(0.11, 0.012, 0.016, 2, 0.004),
            cardLedMat
        );
        cardLed.position.set(0.36, 1.958, 0.638);
        this.atmRoot.add(cardLed);
        this.parts.cardLedMaterial = cardLedMat;
    }

    /**
     * Mounts the physical 4x3 keypad cleanly onto the sloped ergonomic deck.
     */
    _buildKeypadDeck() {
        this.keypad.group.position.set(0, 1.65, 0.725);
        this.keypad.group.rotation.x = -0.76; // aligned seamlessly with the sloped shelf
        this.atmRoot.add(this.keypad.group);
    }

    /**
     * Builds the lower cash dispenser bay, sliding armored shutter,
     * and layered stack of fictional Indian simulation currency notes.
     */
    _buildCashDispenser() {
        const bayCenterY = 0.88;
        const bayZ = 0.65;

        // Outer metallic dispenser bezel
        const dispenserBezel = new THREE.Mesh(
            new RoundedBoxGeometry(0.68, 0.24, 0.055, 3, 0.014),
            this.materials.brushedSteel
        );
        dispenserBezel.position.set(0, bayCenterY, bayZ);
        dispenserBezel.castShadow = true;
        dispenserBezel.receiveShadow = true;
        this.atmRoot.add(dispenserBezel);

        // Dark recessed chamber inside bezel
        const cavity = new THREE.Mesh(
            new THREE.BoxGeometry(0.56, 0.14, 0.07),
            new THREE.MeshStandardMaterial({ color: 0x030508, roughness: 0.92 })
        );
        cavity.position.set(0, bayCenterY - 0.01, bayZ + 0.004);
        this.atmRoot.add(cavity);

        // Bottom cash tray lip protruding slightly forward
        const trayLip = new THREE.Mesh(
            new RoundedBoxGeometry(0.60, 0.025, 0.14, 2, 0.006),
            this.materials.darkTrim
        );
        trayLip.position.set(0, bayCenterY - 0.088, bayZ + 0.055);
        trayLip.receiveShadow = true;
        this.atmRoot.add(trayLip);

        // Animated sliding armored shutter door
        const shutterClosedY = bayCenterY - 0.01;
        const shutterOpenY = bayCenterY + 0.095;
        const cashShutter = new THREE.Mesh(
            new RoundedBoxGeometry(0.54, 0.12, 0.018, 2, 0.004),
            new THREE.MeshStandardMaterial({
                color: 0x334155,
                metalness: 0.82,
                roughness: 0.28
            })
        );
        cashShutter.position.set(0, shutterClosedY, bayZ + 0.032);
        this.atmRoot.add(cashShutter);

        // Dispenser status LED bar
        const dispenserLedMat = new THREE.MeshStandardMaterial({
            color: 0x0ea5e9,
            emissive: 0x0284c7,
            emissiveIntensity: 0.55
        });
        const dispenserLed = new THREE.Mesh(
            new RoundedBoxGeometry(0.28, 0.012, 0.014, 2, 0.004),
            dispenserLedMat
        );
        dispenserLed.position.set(0, bayCenterY + 0.092, bayZ + 0.032);
        this.atmRoot.add(dispenserLed);

        // Currency note stack group
        const cashStackGroup = new THREE.Group();
        cashStackGroup.name = 'dispensed-cash-stack';
        const cashHiddenZ = bayZ - 0.10;
        const cashDispensedZ = bayZ + 0.17;
        cashStackGroup.position.set(0, bayCenterY - 0.042, cashHiddenZ);
        cashStackGroup.visible = false;
        this.atmRoot.add(cashStackGroup);

        this.parts.cashShutter = cashShutter;
        this.parts.shutterClosedY = shutterClosedY;
        this.parts.shutterOpenY = shutterOpenY;
        this.parts.cashStackGroup = cashStackGroup;
        this.parts.cashHiddenZ = cashHiddenZ;
        this.parts.cashDispensedZ = cashDispensedZ;
        this.parts.dispenserLedMaterial = dispenserLedMat;

        // Populate default 500-note stack
        this.updateCashNotes([{ denomination: 500, count: 4 }]);
    }

    /**
     * Rebuilds the visual 3D currency note stack to reflect withdrawn denominations.
     * @param {Array<{denomination: number, count: number}>} breakdown
     */
    updateCashNotes(breakdown = [{ denomination: 500, count: 4 }]) {
        const group = this.parts.cashStackGroup;
        if (!group) return;

        while (group.children.length > 0) {
            const child = group.children[0];
            group.remove(child);
            child.geometry?.dispose();
            child.material?.dispose();
        }

        // Build up to 8 visible stacked notes proportionally
        const notesToRender = [];
        for (const item of breakdown) {
            const visualCount = Math.min(item.count, 5);
            for (let i = 0; i < visualCount && notesToRender.length < 8; i++) {
                notesToRender.push(item.denomination);
            }
        }
        if (notesToRender.length === 0) notesToRender.push(500);

        const noteGeo = new THREE.BoxGeometry(0.30, 0.0022, 0.145);
        notesToRender.forEach((denom, idx) => {
            const tex = this.noteTextures[denom] || this.noteTextures[500];
            const mat = new THREE.MeshStandardMaterial({
                map: tex,
                roughness: 0.55,
                metalness: 0.05
            });
            const note = new THREE.Mesh(noteGeo, mat);
            note.position.set(0, idx * 0.0028, idx * 0.004);
            note.rotation.y = (idx - notesToRender.length / 2) * 0.012;
            note.castShadow = true;
            note.userData.interactiveType = 'cash';
            group.add(note);
        });
    }

    /**
     * Places the interactive 3D ATM Card and Thermal Receipt Printer mesh.
     */
    _buildCardAndReceiptAssets() {
        const cardGroup = createAtmCard();
        const cardIdlePos = new THREE.Vector3(0.49, 1.96, 1.05);
        const cardSlotEntryPos = new THREE.Vector3(0.36, 1.91, 0.77);
        const cardInsertedPos = new THREE.Vector3(0.36, 1.91, 0.50);
        const cardEjectedPos = new THREE.Vector3(0.36, 1.91, 0.76);

        cardGroup.position.copy(cardIdlePos);
        cardGroup.rotation.set(-0.28, -0.32, 0.04);
        this.atmRoot.add(cardGroup);

        this.parts.cardGroup = cardGroup;
        this.parts.cardIdlePos = cardIdlePos;
        this.parts.cardSlotEntryPos = cardSlotEntryPos;
        this.parts.cardInsertedPos = cardInsertedPos;
        this.parts.cardEjectedPos = cardEjectedPos;

        // Thermal paper receipt mesh emerging from printer slot (-0.36, 1.91, 0.626)
        const receiptGeo = new THREE.PlaneGeometry(0.145, 0.21, 1, 8);
        // Subtle natural paper curl along Y
        const pos = receiptGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            const norm = (0.105 - y) / 0.21; // 0 at top (inside slot), 1 at bottom tip
            pos.setZ(i, Math.sin(norm * Math.PI * 0.6) * 0.018);
        }
        receiptGeo.computeVertexNormals();

        const receiptMat = new THREE.MeshStandardMaterial({
            map: this.receiptTexture,
            roughness: 0.72,
            metalness: 0.02,
            side: THREE.DoubleSide
        });

        const receiptMesh = new THREE.Mesh(receiptGeo, receiptMat);
        receiptMesh.rotation.x = -0.95; // slopes forward & down from slot
        const receiptHiddenPos = new THREE.Vector3(-0.36, 1.90, 0.56);
        const receiptVisiblePos = new THREE.Vector3(-0.36, 1.84, 0.72);
        receiptMesh.position.copy(receiptHiddenPos);
        receiptMesh.visible = false;
        receiptMesh.castShadow = true;
        receiptMesh.userData.interactiveType = 'receipt';
        this.atmRoot.add(receiptMesh);

        this.parts.receiptMesh = receiptMesh;
        this.parts.receiptHiddenPos = receiptHiddenPos;
        this.parts.receiptVisiblePos = receiptVisiblePos;
    }

    /**
     * Updates the 3D thermal paper receipt texture with real transaction details.
     * @param {object} receipt
     */
    updateReceipt(receipt) {
        if (!receipt) return;
        drawReceiptCanvas(this.receiptCanvas, receipt);
        this.receiptTexture.needsUpdate = true;
    }
}
