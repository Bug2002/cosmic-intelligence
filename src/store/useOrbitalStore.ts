import { create } from 'zustand';

interface OrbitalState {
    positions0: Float32Array | null;
    positions1: Float32Array | null;
    colors: Float32Array | null;
    satnums: Float32Array | null;
    heatmapData: Float32Array | null;
    groupCounts: Record<string, number>;
    hoverTelemetry: { id: number, altitude: string, velocity: string, inclination: string } | null;
    loadingGroups: Set<string>;
    timestamp: number; // Worker reference time
    propagationMs: number; // Last SGP4 math execution time
    count: number;
    status: string;
    isInitialized: boolean;
    activeGroups: string[];
    showHeatmap: boolean;
    showProjection: boolean;
    projectedSatelliteId: number | null;
    projectedPath: Float32Array | null;
    toggleGroup: (group: string) => void;
    toggleHeatmap: () => void;
    toggleProjection: () => void;
    setProjectedSatellite: (id: number | null) => void;
    setProjectedPath: (path: Float32Array | null) => void;
    setPositions: (pos0: Float32Array, pos1: Float32Array, colors: Float32Array, satnums: Float32Array, count: number, timestamp: number, propagationMs: number) => void;
    setHeatmapData: (data: Float32Array) => void;
    setGroupCounts: (counts: Record<string, number>) => void;
    setHoverTelemetry: (telemetry: { id: number, altitude: string, velocity: string, inclination: string } | null) => void;
    setLoadingGroup: (group: string, isLoading: boolean) => void;
    setStatus: (status: string) => void;
    setInitialized: (val: boolean) => void;
}

export const useOrbitalStore = create<OrbitalState>((set) => ({
    positions0: null,
    positions1: null,
    colors: null,
    satnums: null,
    heatmapData: null,
    groupCounts: {},
    hoverTelemetry: null,
    loadingGroups: new Set(),
    timestamp: 0,
    propagationMs: 0,
    count: 0,
    status: 'Offline',
    isInitialized: false,
    activeGroups: ['iss', 'starlink'], // Base mission control default
    showHeatmap: false,
    showProjection: true,
    projectedSatelliteId: null,
    projectedPath: null,
    toggleGroup: (group) => set((state) => {
        const groups = new Set(state.activeGroups);
        if (groups.has(group)) {
            groups.delete(group);
        } else {
            groups.add(group);
        }
        return { activeGroups: Array.from(groups) };
    }),
    toggleHeatmap: () => set((state) => ({ showHeatmap: !state.showHeatmap })),
    toggleProjection: () => set((state) => ({ showProjection: !state.showProjection })),
    setProjectedSatellite: (id) => set({ projectedSatelliteId: id }),
    setProjectedPath: (path) => set({ projectedPath: path }),
    setPositions: (positions0, positions1, colors, satnums, count, timestamp, propagationMs) => set({ positions0, positions1, colors, satnums, count, timestamp, propagationMs }),
    setHeatmapData: (heatmapData) => set({ heatmapData }),
    setGroupCounts: (counts) => set({ groupCounts: counts }),
    setHoverTelemetry: (telemetry) => set({ hoverTelemetry: telemetry }),
    setLoadingGroup: (group, isLoading) => set((state) => {
        const next = new Set(state.loadingGroups);
        if (isLoading) next.add(group);
        else next.delete(group);
        return { loadingGroups: next };
    }),
    setStatus: (status) => set({ status }),
    setInitialized: (isInitialized) => set({ isInitialized })
}));
