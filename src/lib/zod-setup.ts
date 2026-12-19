import { z } from "zod";

/** Zod otherwise probes `new Function("")` to compile checks, which the Content-Security-Policy refuses. */
z.config({ jitless: true });
