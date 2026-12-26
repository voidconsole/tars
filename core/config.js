// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const defaults = {
	mode: "interpreter",
	toolsets: ["fluxon", "mathematica"],
	settings: {
		ai_debug: false,
		rational_compute: false,
		preserve_comments: true,
		stochastic_settings: {
			engine: "mulberry32",
			default_seed: false,
		},
	},
};

let loaded = structuredClone(defaults);

try {
	const here = dirname(fileURLToPath(import.meta.url));
	const path = resolve(here, "../tars.json");
	const raw = readFileSync(path, "utf-8");
	const stripped = raw
		.replace(/^\s*"[^"]*"\s*/, "")
		.replace(/\/\/.*$/gm, "")
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/,\s*([}\]])/g, "$1");

	const parsed = JSON.parse(stripped);
	const stochastic =
		parsed.settings?.["stochastic_settings:"] ??
		parsed.settings?.stochastic_settings ??
		{};

	loaded = {
		...defaults,
		...parsed,
		settings: {
			...defaults.settings,
			...(parsed.settings ?? {}),
			stochastic_settings: {
				...defaults.settings.stochastic_settings,
				...stochastic,
			},
		},
	};
} catch {
	// no tars.json -> defaults
}

export default loaded;
