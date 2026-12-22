import { useEffect, useRef } from "react";
import * as T from "three";
import { armory } from "./guns";
// Slowly turning view of one gun, in profile most of the time.
export default function Preview({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null),
    shown = useRef(id);
  shown.current = id;
  useEffect(() => {
    const canvas = ref.current!;
    let r: T.WebGLRenderer;
    try {
      r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      return;
    }
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(24, 1, 0.05, 20),
      guns = armory(),
      stand = new T.Group();
    scene.add(new T.HemisphereLight(0xffffff, 0x50606f, 3), stand);
    const key = new T.DirectionalLight(0xffe2c4, 3.4);
    key.position.set(2, 3, 2);
    scene.add(key);
    let current = -1,
      raf = 0;
    function loop(t: number) {
      raf = requestAnimationFrame(loop);
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      if (current !== shown.current) {
        current = shown.current;
        stand.clear();
        const mesh = guns.model(current),
          box = new T.Box3().setFromObject(mesh),
          size = box.getSize(new T.Vector3());
        mesh.position.sub(box.getCenter(new T.Vector3()));
        stand.add(mesh);
        const fit = Math.max(size.z / (w / h), size.y) / 2;
        camera.position.set(0, 0, (fit / Math.tan((12 * Math.PI) / 180)) * 1.2);
      }
      r.setPixelRatio(Math.min(devicePixelRatio, 2));
      r.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      stand.rotation.set(0.12, Math.PI / 2 + Math.sin(t * 0.0007) * 0.5, 0);
      r.render(scene, camera);
    }
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      guns.dispose();
      r.dispose();
    };
  }, []);
  return <canvas ref={ref} className="preview" />;
}
