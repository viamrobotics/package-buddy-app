import { defineConfig } from 'vite';

// Viam serves the app under /machine/<id>/, so asset URLs must be relative.
export default defineConfig({ base: './' });
