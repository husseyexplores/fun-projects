<div align="center">

# Boids

**Birds that flock with no leader.**

Each bird follows three rules about the few birds near it: don't crowd them, fly the way they fly,<br>stay close. Nobody is in charge, and a flock forms anyway.

<img src="media/boids.gif" width="720" alt="A few hundred birds forming flocks that split, merge and wrap around the edges">

<sub><a href="https://projects.husseyexplores.com/boids/">Open it in the browser</a> · install it as an app · works offline</sub>

</div>

- **How it works** switches the rules on one at a time, so you can see what each one adds.
- **One bird's view**: follow a single bird and see its field of vision, the neighbours it notices and the pull of each rule.
- A slider for every rule, how far and how wide a bird can see, speed and flock size. Presets for a classic flock, a tight one, a loose swarm, chaos and a school of fish.
- Tap to scatter the flock or pull it in, drop rocks for it to flow around, switch between wrap-around edges and walls.

Based on Craig Reynolds' boids (1987).

## Code

- `site/`: the app. Open `site/index.html` straight from disk, or use the hosted copy.
- `site/assets/flock.js`: the simulation, no drawing. `site/assets/pages/index.js`: canvas, controls, the stepper.
- `checks/flock-check.mjs`: tests for the simulation (`node projects/boids/checks/flock-check.mjs`).

Part of [fun-projects](../../README.md).
