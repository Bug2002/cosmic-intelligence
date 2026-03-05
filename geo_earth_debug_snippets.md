# GeoEarthPreview.tsx Scale Debug Snippets

```tsx
// 1. The entire <group ref={earthGroupRef}> block
<group ref={earthGroupRef}>
    {/* 🔴 DIAGNOSTIC RED WIREFRAME (PHASE 6.9) 🔴 */}
    {/* Prove exactly where R_ISS physically renders in the engine layer */}
    <mesh renderOrder={99}>
        <sphereGeometry args={[R_ISS, 32, 32]} />
        <meshBasicMaterial wireframe={true} color="red" />
    </mesh>

    <CountryOutlines radius={R_EARTH} />

    {/* Extended Atmospheric Glow Volume */}
    <Sphere args={[2.08, 64, 64]}>
        <meshPhongMaterial
            color="#55aaff"
            transparent
            opacity={0.06}
            blending={THREE.AdditiveBlending}
            side={THREE.BackSide}
            depthWrite={false}
        />
    </Sphere>

    {/* Inner Atmospheric Haze (Realism Polish) */}
    <Sphere args={[2.015, 64, 64]}>
        <meshBasicMaterial
            color="#3388ff"
            transparent
            opacity={0.12}
            blending={THREE.AdditiveBlending}
            side={THREE.FrontSide}
            depthWrite={false}
        />
    </Sphere>

    {/* Subtle Cloud Sphere Layer (Rotation Feel) */}
    <Sphere args={[2.04, 64, 64]} ref={cloudRef}>
        <meshLambertMaterial
            color="#ffffff"
            transparent
            opacity={0.08}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            wireframe={true}
        />
    </Sphere>

    {/* User Location Pin */}
    <group position={userPos}>
        <group rotation={[Math.PI / 2, 0, 0]}>
            <mesh
                ref={userMarkerRef}
                onPointerOver={(e) => { e.stopPropagation(); setIsUserHovered(true); document.body.style.cursor = 'pointer'; }}
                onPointerOut={() => { setIsUserHovered(false); document.body.style.cursor = 'auto'; }}
            >
                {/* MASSIVE INVISIBLE HITBOX ON LAYER 1 */}
                <mesh visible={false} layers={1} userData={{ targetId: 'USER' }}>
                    <sphereGeometry args={[0.35, 16, 16]} />
                    <meshBasicMaterial />
                </mesh>

                {/* Sharp central dot */}
                <sphereGeometry args={[0.015, 16, 16]} />
                <meshBasicMaterial color="#78b4ff" />

                {/* Outer subtle static glow */}
                <mesh>
                    <sphereGeometry args={[0.025, 16, 16]} />
                    <meshBasicMaterial color="#78b4ff" transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>

                {/* Animated faint expanding ring */}
                <mesh ref={pulseRingRef}>
                    <ringGeometry args={[0.04, 0.05, 32]} />
                    <meshBasicMaterial color="#5599ff" transparent opacity={0.3} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
                </mesh>

                {/* Soft vertical drop-pin line */}
                <mesh position={[0, 0, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.003, 0.003, 0.4, 8]} />
                    <meshBasicMaterial color="#78b4ff" transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>

                {/* Selection Highlight Ring */}
                {selectedTarget === 'USER' && (
                    <mesh>
                        <ringGeometry args={[0.06, 0.07, 32]} />
                        <meshBasicMaterial color="#ffffff" transparent opacity={0.8} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
                    </mesh>
                )}

                {/* Hover Micro-Tag */}
                <Html distanceFactor={10} zIndexRange={[100, 0]} center>
                    <div className={`transition-all duration-300 transform ${isUserHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'} text-[9px] uppercase font-bold tracking-widest text-[#78b4ff] whitespace-nowrap bg-[#0b162c]/80 px-2 py-0.5 rounded border border-[#78b4ff]/30 backdrop-blur-md mt-6 shadow-lg pointer-events-none`}>
                        {userCountry}
                    </div>
                </Html>
            </mesh>
        </group>
    </group>

    {/* ISS Marker with Trail */}
    <Trail
        width={0.5} // Thinner, elegant trail
        color={withinSkyRegion ? "#00ff66" : "#78b4ff"}
        length={150}
        decay={2}
        local={false}
        stride={0}
        interval={1}
        attenuation={(t) => t * t}
    >
        <mesh
            position={targetIssPos}
            ref={issMarkerRef}
            renderOrder={20}
            onPointerOver={(e) => { e.stopPropagation(); setIsIssHovered(true); document.body.style.cursor = 'pointer'; }}
            onPointerOut={() => { setIsIssHovered(false); document.body.style.cursor = 'auto'; }}
        >
            {/* HUGE INVISIBLE COLLIDER ON LAYER 1 */}
            <mesh visible={false} layers={1} userData={{ targetId: 'ISS' }}>
                <sphereGeometry args={[0.35, 16, 16]} />
                <meshBasicMaterial depthTest={false} />
            </mesh>

            {/* Metallic Capsule - scaled up 15% for visibility */}
            <capsuleGeometry args={[0.016, 0.066, 4, 16]} />
            <meshPhongMaterial
                color="#00ff99"
                specular="#00ff99"
                shininess={100}
                emissive="#00ff99"
                emissiveIntensity={selectedTarget === 'ISS' ? 2.5 : 1.2}
                depthTest={false}
                depthWrite={false}
            />
            {/* Dark contrast rim - ensures visibility over bright hemisphere */}
            <mesh>
                <capsuleGeometry args={[0.020, 0.070, 4, 16]} />
                <meshBasicMaterial color="#001a10" depthTest={false} depthWrite={false} side={THREE.BackSide} />
            </mesh>

            {/* Selection glow - only when actively selected */}
            {selectedTarget === 'ISS' && (
                <mesh>
                    <sphereGeometry args={[0.050, 16, 16]} />
                    <meshBasicMaterial color="#00ff99" transparent opacity={0.25} blending={THREE.NormalBlending} depthTest={false} depthWrite={false} />
                </mesh>
            )}

            {/* Selection Target Ring */}
            {selectedTarget === 'ISS' && (
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.06, 0.07, 32]} />
                    <meshBasicMaterial color={withinSkyRegion ? "#00ff66" : "#ffffff"} transparent opacity={0.8} depthWrite={false} side={THREE.DoubleSide} />
                </mesh>
            )}

            {/* Hover Micro-Tag */}
            <Html distanceFactor={10} zIndexRange={[100, 0]} center>
                <div className={`transition-all duration-300 transform ${isIssHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'} text-[8.5px] font-bold uppercase whitespace-nowrap bg-[#0b162c]/80 px-2 py-0.5 rounded border backdrop-blur-md mb-8 shadow-lg ${withinSkyRegion ? 'text-[#00ff66] border-[#00ff66]/30' : 'text-[#78b4ff] border-[#78b4ff]/20'} pointer-events-none`}>
                    ZARYA (ISS)
                </div>
            </Html>
        </mesh>
    </Trail>

    {/* Contextual Geopolitical Orbit Mapping Ring - 51.6 deg Inclination */}
    <group rotation={[51.6 * (Math.PI / 180), 0, 0]}>
        <mesh renderOrder={5}>
            <torusGeometry args={[R_ISS, 0.003, 8, 128]} />
            <meshBasicMaterial
                color={withinSkyRegion ? "#00ff99" : "#78b4ff"}
                transparent
                opacity={0.45}
                depthWrite={false}
            />
        </mesh>
    </group>

</group>
```

```tsx
// 2. All sphereGeometry args
<sphereGeometry args={[R_ISS, 32, 32]} /> // Diagnostic wireframe
<Sphere args={[2.08, 64, 64]}> // Outer glow (from drei)
<Sphere args={[2.015, 64, 64]}> // Inner haze (from drei)
<Sphere args={[2.04, 64, 64]} ref={cloudRef}> // Cloud layer (from drei)
<sphereGeometry args={[0.35, 16, 16]} /> // User hitbox
<sphereGeometry args={[0.015, 16, 16]} /> // User dot
<sphereGeometry args={[0.025, 16, 16]} /> // User static glow
<sphereGeometry args={[0.35, 16, 16]} /> // ISS collider
<sphereGeometry args={[0.050, 16, 16]} /> // ISS selection glow
// From CountryOutlines component:
<Sphere args={[radius, 64, 32]}> // Base Sphere (radius = 2.0)
<Sphere args={[radius + 0.002, 36, 18]}> // Graticule
```

```tsx
// 3. Any .scale calls
issMarkerRef.current.scale.setScalar(issPulse);
userMarkerRef.current.scale.setScalar(usrPulse);
pulseRingRef.current.scale.setScalar(scale);

// Inside canvas setup (not .current)
// d3.geoEquirectangular().translate([1024, 512]).scale(2048 / (2 * Math.PI));
```

```tsx
// 4. The latLonToVector3 function
function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lon + 90) * (Math.PI / 180);

    return new THREE.Vector3(
        -(radius * Math.sin(phi) * Math.cos(theta)),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
    );
}
```

```tsx
// 5. The useFrame block
useFrame((state, delta) => {
    // 1. Calculate precise UTC Time
    const nowUTC = new Date().toISOString();
    const now = new Date(nowUTC);

    // 2. Keep Sun Vector exactly pinned to ECEF (Earth-Centered, Earth-Fixed) mathematically
    const [sunLat, sunLon] = getSolarPosition(now);
    setSolarPosition(latLonToVector3(sunLat, sunLon, 15)); // Mount sun 15 units away

    // 3. Periodically update solar UX context (throttle to avoid thrashing)
    if (Math.floor(state.clock.elapsedTime * 10) % 50 === 0) {
        setSolarContext(getLocalSolarContext(userLat, userLon, sunLat, sunLon));
    }

    // 4. Smoothly transition the ISS marker and apply 1.8s Sinusoidal Breathing
    if (issMarkerRef.current) {
        // 1. Interpolate position using Spherical Linear Interpolation (slerp)
        // Slerp prevents the marker from cutting through the globe (a chord) during the transit.
        const startQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), issMarkerRef.current.position.clone().normalize());
        const endQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), targetIssPos.clone().normalize());
        
        // 🛑 DIAGNOSTIC MODE: Freeze slerp interpolation to verify true geometric alignment.
        // startQuat.slerp(endQuat, delta * 1.5);

        // Apply locked end target rotation directly to base vector and enforce exact radial altitude
        const newPos = new THREE.Vector3(0, 1, 0).applyQuaternion(endQuat).multiplyScalar(R_ISS);
        issMarkerRef.current.position.copy(newPos);
        
        // 2. FORCE Strict Radial Distance (Safety Redundancy)
        issMarkerRef.current.position.normalize().multiplyScalar(R_ISS);

        // ⚠️ DIAGNOSTIC: Confirm physical distance to origin every 60 frames (approx 1 sec)
        if (Math.floor(state.clock.elapsedTime * 60) % 60 === 0 && selectedTarget === 'ISS') {
            console.log('ISS distance from origin:', issMarkerRef.current.position.length(), '| Configured R_ISS:', R_ISS);
        }

        // 3. Point AWAY from Earth center (outward along radial direction)
        const outward = issMarkerRef.current.position.clone().normalize().multiplyScalar(R_ISS + 10);
        issMarkerRef.current.lookAt(outward);

        // 1.8s Breathing effect: amplitude ~1.0 -> 1.06
        const issPulse = 1.0 + Math.sin(state.clock.elapsedTime * (Math.PI * 2 / 1.8)) * 0.03 + 0.03;
        issMarkerRef.current.scale.setScalar(issPulse);
    }

    // Apply softer pulse to user marker (1.0 -> 1.04)
    if (userMarkerRef.current) {
        const usrPulse = 1.0 + Math.sin(state.clock.elapsedTime * (Math.PI * 2 / 1.8)) * 0.02 + 0.02;
        userMarkerRef.current.scale.setScalar(usrPulse);
    }

    // 5. Aesthetic Cloud drift layer
    if (cloudRef.current) {
        cloudRef.current.rotation.y += delta * 0.015;
    }

    // 6. Opposite-direction Starfield drift
    if (starsRef.current) {
        starsRef.current.rotation.y -= delta * 0.005;
    }

    // Pulse user marker
    if (pulseRingRef.current) {
        const scale = 1 + (state.clock.elapsedTime % 2); // Expanding pulse
        const opacity = Math.max(0, 1 - (scale - 1)); // Fade out as it expands
        pulseRingRef.current.scale.setScalar(scale);
        if (pulseRingRef.current.material instanceof THREE.MeshBasicMaterial) {
            pulseRingRef.current.material.opacity = opacity * 0.5;
        }
    }
});
```
