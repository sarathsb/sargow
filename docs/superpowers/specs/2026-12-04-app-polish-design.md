# Student app polish (approved 2026-12-04)

Goal: the mobile app feels premium and alive. Mobile only.

- Icons: Cupertino (already a dependency) in place of Material icons.
- Splash: about 2 s logo and tagline animation drawn in code (no video file).
- Quiz footer: Next is the filled button; Check is small and light. Behaviour unchanged.
- Notes: ruled notebook background like the dashboard card; text size, search in note,
  highlight lines, own jottings, share. Stored on the phone only.
- Motion: page transitions, staggered lists, press feedback, tab icon bounce, quiz
  question slide. Off when the OS asks for reduced motion.
- New strings in English and Malayalam.

Approaches considered: Phosphor icon package (new dependency, rejected); video file
splash (size and start delay, only if the owner supplies one).
