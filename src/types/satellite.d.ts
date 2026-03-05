// Manual type declarations for satellite.js (no official @types package)
declare module 'satellite.js' {
    export interface SatRec {
        error: number;
        satnum: string;
    }

    export interface EciVec3<T = number> {
        x: T;
        y: T;
        z: T;
    }

    export interface StateVector {
        position: EciVec3 | false;
        velocity: EciVec3 | false;
    }

    export function twoline2satrec(tleLine1: string, tleLine2: string): SatRec;
    export function propagate(satrec: SatRec, date: Date): StateVector;
    export function gstime(date: Date): number;
    export function eciToEcf(positionEci: EciVec3, gmst: number): EciVec3;
    export function eciToGeodetic(positionEci: EciVec3, gmst: number): { latitude: number; longitude: number; height: number };

    export interface LookAngles {
        azimuth: number;
        elevation: number;
        rangeSat: number;
    }
    export function ecfToLookAngles(observerGd: { latitude: number; longitude: number; height: number }, positionEcf: EciVec3): LookAngles;

    export function degreesToRadians(degrees: number): number;
    export function degreesLat(radians: number): number;
    export function degreesLong(radians: number): number;
}
