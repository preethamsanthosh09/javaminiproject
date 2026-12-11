/**
 * animations.js
 * Coordinates GSAP-powered mechanical 3D ATM animations:
 * card insertion/ejection, cash shutter & note dispensing,
 * cash deposit feed, receipt printing, keypad press, and LED feedback.
 */

import gsap from 'gsap';

export class AtmAnimations {
    /**
     * @param {object} parts - References to animated 3D meshes/groups from AtmModel.
     */
    constructor(parts) {
        this.parts = parts;
        this.activeTweens = new Set();
    }

    /**
     * Tracks tweens so they can be cleanly cancelled without overwriting onComplete.
     * @param {gsap.core.Tween | gsap.core.Timeline} tween
     */
    _track(tween) {
        this.activeTweens.add(tween);
        const prevComplete = tween.eventCallback('onComplete');
        tween.eventCallback('onComplete', (...args) => {
            this.activeTweens.delete(tween);
            if (typeof prevComplete === 'function') {
                prevComplete.apply(tween, args);
            }
        });
        return tween;
    }

    /**
     * Smoothly moves and rotates the 3D ATM card into the reader slot.
     * @returns {Promise<void>}
     */
    animateCardInsert() {
        const { cardGroup, cardSlotEntryPos, cardInsertedPos } = this.parts;
        if (!cardGroup) return Promise.resolve();

        gsap.killTweensOf(cardGroup.position);
        gsap.killTweensOf(cardGroup.rotation);

        cardGroup.visible = true;

        return new Promise((resolve) => {
            const tl = gsap.timeline({ onComplete: resolve });

            // Step 1: Align flat in front of the card throat
            tl.to(cardGroup.position, {
                x: cardSlotEntryPos.x,
                y: cardSlotEntryPos.y,
                z: cardSlotEntryPos.z,
                duration: 0.45,
                ease: 'power2.out'
            }, 0);

            tl.to(cardGroup.rotation, {
                x: -Math.PI / 2,
                y: 0,
                z: -Math.PI / 2,
                duration: 0.45,
                ease: 'power2.out'
            }, 0);

            // Step 2: Glide smoothly inside the reader slot
            tl.to(cardGroup.position, {
                x: cardInsertedPos.x,
                y: cardInsertedPos.y,
                z: cardInsertedPos.z,
                duration: 0.65,
                ease: 'power2.inOut'
            }, 0.42);

            this._track(tl);
        });
    }

    /**
     * Ejects the 3D ATM card partway out of the reader slot for collection.
     * @returns {Promise<void>}
     */
    animateCardEject() {
        const { cardGroup, cardEjectedPos, cardIdlePos } = this.parts;
        if (!cardGroup) return Promise.resolve();

        gsap.killTweensOf(cardGroup.position);
        gsap.killTweensOf(cardGroup.rotation);

        cardGroup.visible = true;

        return new Promise((resolve) => {
            const tl = gsap.timeline({ onComplete: resolve });

            // Slide partway out of throat
            tl.to(cardGroup.position, {
                x: cardEjectedPos.x,
                y: cardEjectedPos.y,
                z: cardEjectedPos.z,
                duration: 0.55,
                ease: 'back.out(1.4)'
            });

            // Pause slightly so user sees ejection, then return to ready hover pose
            tl.to(cardGroup.position, {
                x: cardIdlePos.x,
                y: cardIdlePos.y,
                z: cardIdlePos.z,
                duration: 0.65,
                delay: 0.5,
                ease: 'power2.inOut'
            });

            tl.to(cardGroup.rotation, {
                x: -0.35,
                y: -0.25,
                z: 0.06,
                duration: 0.65,
                ease: 'power2.inOut'
            }, '<');

            this._track(tl);
        });
    }

    /**
     * Depresses and rebounds an individual 3D physical keypad button.
     * @param {THREE.Mesh} buttonMesh
     */
    animateKeypadButton(buttonMesh) {
        if (!buttonMesh) return;
        const baseZ = buttonMesh.userData.baseZ ?? buttonMesh.position.z;

        gsap.killTweensOf(buttonMesh.position);
        const tl = gsap.timeline();
        tl.to(buttonMesh.position, {
            z: baseZ - 0.013,
            duration: 0.065,
            ease: 'power2.out'
        }).to(buttonMesh.position, {
            z: baseZ,
            duration: 0.12,
            ease: 'power2.inOut'
        });

        const capMat = buttonMesh.userData.capMaterial;
        if (capMat && 'emissiveIntensity' in capMat) {
            const prevIntensity = buttonMesh.userData.baseEmissive ?? 0.04;
            gsap.killTweensOf(capMat);
            gsap.timeline()
                .to(capMat, { emissiveIntensity: 0.75, duration: 0.06 })
                .to(capMat, { emissiveIntensity: prevIntensity, duration: 0.18 });
        }

        this._track(tl);
    }

    /**
     * Opens the cash dispenser shutter and slides out the currency stack.
     * @returns {Promise<void>}
     */
    animateCashDispense() {
        const { cashShutter, cashStackGroup, cashHiddenZ, cashDispensedZ, shutterClosedY, shutterOpenY } = this.parts;
        if (!cashShutter || !cashStackGroup) return Promise.resolve();

        gsap.killTweensOf(cashShutter.position);
        gsap.killTweensOf(cashStackGroup.position);

        cashStackGroup.visible = true;
        cashStackGroup.position.z = cashHiddenZ;

        return new Promise((resolve) => {
            const tl = gsap.timeline({ onComplete: resolve });

            // Open armored shutter upward
            tl.to(cashShutter.position, {
                y: shutterOpenY,
                duration: 0.35,
                ease: 'power2.out'
            });

            // Feed note stack out smoothly
            tl.to(cashStackGroup.position, {
                z: cashDispensedZ,
                duration: 0.75,
                ease: 'power3.out'
            }, 0.25);

            // Slight fan settle on individual notes
            cashStackGroup.children.forEach((note, idx) => {
                note.position.y = idx * 0.0028;
                tl.fromTo(
                    note.rotation,
                    { x: 0 },
                    { x: (idx - 2) * 0.012, duration: 0.4, ease: 'power1.out' },
                    0.45 + idx * 0.03
                );
            });

            this._track(tl);
        });
    }

    /**
     * Retracts/clears the collected cash and closes the dispenser shutter.
     * @returns {Promise<void>}
     */
    animateCashCollect() {
        const { cashShutter, cashStackGroup, cashHiddenZ, cashDispensedZ, shutterClosedY } = this.parts;
        if (!cashShutter || !cashStackGroup) return Promise.resolve();

        gsap.killTweensOf(cashShutter.position);
        gsap.killTweensOf(cashStackGroup.position);

        return new Promise((resolve) => {
            const tl = gsap.timeline({
                onComplete: () => {
                    cashStackGroup.visible = false;
                    cashStackGroup.position.z = cashHiddenZ;
                    resolve();
                }
            });

            // User pulls cash outward cleanly
            tl.to(cashStackGroup.position, {
                z: cashDispensedZ + 0.28,
                y: -0.05,
                duration: 0.32,
                ease: 'power2.in'
            });

            tl.set(cashStackGroup, { visible: false });
            tl.set(cashStackGroup.position, { y: 0, z: cashHiddenZ });

            // Close shutter
            tl.to(cashShutter.position, {
                y: shutterClosedY,
                duration: 0.35,
                ease: 'power2.inOut'
            }, 0.22);

            this._track(tl);
        });
    }

    /**
     * Animates cash entering the deposit slot and shutter closing.
     * @returns {Promise<void>}
     */
    animateCashDeposit() {
        const { cashShutter, cashStackGroup, cashHiddenZ, cashDispensedZ, shutterClosedY, shutterOpenY } = this.parts;
        if (!cashShutter || !cashStackGroup) return Promise.resolve();

        gsap.killTweensOf(cashShutter.position);
        gsap.killTweensOf(cashStackGroup.position);

        cashStackGroup.visible = true;
        cashStackGroup.position.set(0, 0, cashDispensedZ + 0.14);

        return new Promise((resolve) => {
            const tl = gsap.timeline({
                onComplete: () => {
                    cashStackGroup.visible = false;
                    cashStackGroup.position.set(0, 0, cashHiddenZ);
                    resolve();
                }
            });

            tl.to(cashShutter.position, {
                y: shutterOpenY,
                duration: 0.32,
                ease: 'power2.out'
            });

            tl.to(cashStackGroup.position, {
                z: cashHiddenZ,
                duration: 0.72,
                ease: 'power2.inOut'
            }, 0.25);

            tl.to(cashShutter.position, {
                y: shutterClosedY,
                duration: 0.32,
                ease: 'power2.inOut'
            }, 0.92);

            this._track(tl);
        });
    }

    /**
     * Slides a printed thermal receipt smoothly out of the printer slot.
     * @returns {Promise<void>}
     */
    animateReceiptPrint() {
        const { receiptMesh, receiptHiddenPos, receiptVisiblePos } = this.parts;
        if (!receiptMesh) return Promise.resolve();

        gsap.killTweensOf(receiptMesh.position);
        gsap.killTweensOf(receiptMesh.scale);

        receiptMesh.visible = true;
        receiptMesh.position.copy(receiptHiddenPos);
        receiptMesh.scale.set(1, 0.08, 1);

        return new Promise((resolve) => {
            const tl = gsap.timeline({ onComplete: resolve });

            tl.to(receiptMesh.position, {
                x: receiptVisiblePos.x,
                y: receiptVisiblePos.y,
                z: receiptVisiblePos.z,
                duration: 0.7,
                ease: 'power2.out'
            }, 0);

            tl.to(receiptMesh.scale, {
                y: 1,
                duration: 0.7,
                ease: 'power2.out'
            }, 0);

            this._track(tl);
        });
    }

    /**
     * Collects/clears the receipt from the printer slot.
     * @returns {Promise<void>}
     */
    animateReceiptCollect() {
        const { receiptMesh, receiptHiddenPos, receiptVisiblePos } = this.parts;
        if (!receiptMesh || !receiptMesh.visible) return Promise.resolve();

        gsap.killTweensOf(receiptMesh.position);

        return new Promise((resolve) => {
            const tl = gsap.timeline({
                onComplete: () => {
                    receiptMesh.visible = false;
                    receiptMesh.position.copy(receiptHiddenPos);
                    resolve();
                }
            });

            tl.to(receiptMesh.position, {
                z: receiptVisiblePos.z + 0.22,
                y: receiptVisiblePos.y - 0.06,
                duration: 0.32,
                ease: 'power2.in'
            });

            this._track(tl);
        });
    }

    /**
     * Frame-loop ambient indicators: LED status lights, camera tally, idle card float.
     * @param {number} elapsed - Seconds elapsed
     * @param {object} status - Current ATM state flags
     */
    updateAmbient(elapsed, status) {
        const { cardLedMaterial, dispenserLedMaterial, receiptLedMaterial, camLedMaterial, cardGroup, cardIdlePos } = this.parts;

        // Card slot LED color & pulse
        if (cardLedMaterial) {
            if (status.cardInserted) {
                cardLedMaterial.color.setHex(0x38bdf8);
                cardLedMaterial.emissive.setHex(0x0ea5e9);
                cardLedMaterial.emissiveIntensity = 1.6;
            } else {
                const pulse = 0.9 + Math.sin(elapsed * 4.2) * 0.7;
                cardLedMaterial.color.setHex(0x10b981);
                cardLedMaterial.emissive.setHex(0x059669);
                cardLedMaterial.emissiveIntensity = pulse;
            }
        }

        // Dispenser LED
        if (dispenserLedMaterial) {
            if (status.cashReady) {
                const blink = 1.0 + Math.sin(elapsed * 8.0) * 0.9;
                dispenserLedMaterial.color.setHex(0x22c55e);
                dispenserLedMaterial.emissive.setHex(0x22c55e);
                dispenserLedMaterial.emissiveIntensity = blink;
            } else if (status.busy) {
                dispenserLedMaterial.color.setHex(0xf59e0b);
                dispenserLedMaterial.emissive.setHex(0xf59e0b);
                dispenserLedMaterial.emissiveIntensity = 1.4;
            } else {
                dispenserLedMaterial.color.setHex(0x0ea5e9);
                dispenserLedMaterial.emissive.setHex(0x0284c7);
                dispenserLedMaterial.emissiveIntensity = 0.55;
            }
        }

        // Receipt LED
        if (receiptLedMaterial) {
            if (status.receiptReady) {
                receiptLedMaterial.color.setHex(0x22c55e);
                receiptLedMaterial.emissive.setHex(0x22c55e);
                receiptLedMaterial.emissiveIntensity = 1.2 + Math.sin(elapsed * 6.0) * 0.6;
            } else {
                receiptLedMaterial.color.setHex(0x38bdf8);
                receiptLedMaterial.emissive.setHex(0x0284c7);
                receiptLedMaterial.emissiveIntensity = 0.5;
            }
        }

        // Security camera subtle recording indicator
        if (camLedMaterial) {
            camLedMaterial.emissiveIntensity = 0.8 + Math.sin(elapsed * 2.4) * 0.45;
        }

        // Subtle idle float for the 3D card before insertion
        if (cardGroup && !status.cardInserted && !status.cardBusy && this.activeTweens.size === 0) {
            cardGroup.position.y = cardIdlePos.y + Math.sin(elapsed * 2.0) * 0.014;
            cardGroup.rotation.y = -0.25 + Math.sin(elapsed * 1.2) * 0.05;
        }
    }
}
