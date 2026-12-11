/**
 * camera.js
 * Manages the Three.js PerspectiveCamera, constrained OrbitControls,
 * smooth GSAP camera view transitions, and responsive resize handling.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';

export const CAMERA_PRESETS = {
    front: {
        position: { x: 0.0, y: 1.92, z: 4.85 },
        target: { x: 0.0, y: 1.66, z: 0.15 }
    },
    overview: {
        position: { x: 2.25, y: 2.15, z: 4.55 },
        target: { x: 0.0, y: 1.65, z: 0.12 }
    },
    screen: {
        position: { x: -0.02, y: 2.34, z: 1.92 },
        target: { x: -0.02, y: 2.34, z: 0.56 }
    },
    keypad: {
        position: { x: 0.06, y: 2.22, z: 1.78 },
        target: { x: 0.05, y: 1.65, z: 0.72 }
    },
    dispenser: {
        position: { x: 0.25, y: 1.42, z: 2.05 },
        target: { x: 0.05, y: 1.05, z: 0.66 }
    }
};

export class AtmCameraController {
    /**
     * @param {HTMLElement} container
     * @param {HTMLElement} domElement
     */
    constructor(container, domElement) {
        this.container = container;

        const aspect = Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1);
        this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 80);

        const initial = CAMERA_PRESETS.overview;
        this.camera.position.set(initial.position.x, initial.position.y, initial.position.z);

        this.controls = new OrbitControls(this.camera, domElement);
        this.controls.target.set(initial.target.x, initial.target.y, initial.target.z);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.065;
        this.controls.enablePan = false;
        this.controls.rotateSpeed = 0.75;
        this.controls.zoomSpeed = 0.85;

        // Distance limits
        this.controls.minDistance = 1.45;
        this.controls.maxDistance = 6.4;

        // Prevent going underneath the ATM or flipping overhead
        this.controls.minPolarAngle = 0.28;
        this.controls.maxPolarAngle = Math.PI / 2 - 0.045;

        this.controls.update();
        this.activePreset = 'overview';
    }

    /**
     * Smoothly animates camera and OrbitControls target to a named preset.
     * @param {keyof CAMERA_PRESETS} presetName
     * @param {number} duration
     */
    focusPreset(presetName = 'front', duration = 0.95) {
        const preset = CAMERA_PRESETS[presetName] || CAMERA_PRESETS.front;
        this.activePreset = presetName;

        gsap.killTweensOf(this.camera.position);
        gsap.killTweensOf(this.controls.target);

        gsap.to(this.camera.position, {
            x: preset.position.x,
            y: preset.position.y,
            z: preset.position.z,
            duration,
            ease: 'power3.inOut'
        });

        gsap.to(this.controls.target, {
            x: preset.target.x,
            y: preset.target.y,
            z: preset.target.z,
            duration,
            ease: 'power3.inOut',
            onUpdate: () => this.controls.update()
        });
    }

    /**
     * Updates OrbitControls damping on each animation frame.
     */
    update() {
        this.controls.update();
    }

    /**
     * Adjusts camera projection when container resizes.
     */
    resize() {
        const width = Math.max(this.container.clientWidth, 1);
        const height = Math.max(this.container.clientHeight, 1);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }
}
