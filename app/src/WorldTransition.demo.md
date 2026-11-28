# M3A camera transition

Import `WorldTransition` from `./WorldTransition` and mount it above the video inside its positioned stage. Keep the new camera's player underneath the overlay so it is visible during the fade. Give each switch a unique key to replay the transition, including repeat switches to the same camera.

```tsx
import { WorldTransition } from './WorldTransition';

// In the camera stage, alongside the player. The stage uses position: relative.
{transition && (
  <WorldTransition
    key={transition.id}
    from={transition.from}
    to={{ lat: 30.4515, lon: -91.1871, city: 'Baton Rouge', country: 'US' }}
    onDone={() => setTransition(null)}
  />
)}
```

`from` accepts the previous camera's `{ lat, lon }` in degrees. Omit it to start with the full world. `to` adds `city` and `country`, which appear as `Baton Rouge · US`. The parent owns camera selection and provides any localized place names.

The flight takes 1.4 seconds, followed by a 420 ms destination pulse and a 220 ms fade. `onDone` runs once after the fade so the parent can unmount the overlay. With reduced motion enabled, the overlay is hidden and `onDone` runs as soon as the component mounts. The app inherits light and dark styling from its design tokens.

Regenerate the coarse land dots offline from the repository root with `node scripts/gen-world-dots.mjs`.
