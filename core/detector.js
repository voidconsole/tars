// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0

//structure of syntax
// const syntaxAdv = {
//         //assignment
//         string: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*("[^"\n]*"|'[^'\n]*'|`[^`\n]*`)/,
//         number: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*(\d+(?:\.\d+)?)/,
//         array: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*\[(.*)\]$/m,
//         object: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*\{(.*)\}$/m,
//         function: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*\((.*)\)\s*\{(.*)\}$/m,
//         void: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*void$/,
//         flux: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*(true|false|maybe|maybe[^\S\r\n]*~[^\S\r\n]*0\.\d+){1}/,
//         lattice: /^([A-Za-z]\w*)[^\S\r\n]*:[^\S\r\n]*\|(.*)\|$/m,
//         //conditionals
//         if: /^if[^\S\r\n]*\((.*)\)\s*\{(.*)\}$/m,
//         else_if: /^else if[^\S\r\n]*\((.*)\)[^\S\r\n]*\{(.*)\}$/m,
//         else: /^else[^\S\r\n]*\{(.*)\}$/m,
//         //loops
//         for: /^for[^\S\r\n]*\((.*?)\)[^\S]*\{([^S]*)\}$/,
//         while: /^while[^\S\r\n]*\(.*\)[^\S\r\n]*\{(.*)\}$/m,
//         //function call
//         call: /^[A-Za-z]\w*[^\S\r\n]*\((.*)\)$/,
// };

export const syntax = {
	varname: /^[a-zA-Z_$][a-zA-Z0-9_$]*$/,
        assignment: /[A-Za-z]\w*[^\S\r\n]*:[^\S\r\n]*/,
        if: /if[^\S\r\n]*\(/,
        else_if: /else if[^\S\r\n]*\(/,
        else: /else[^\S\r\n]*\{/,
        for: /for[^\S\r\n]*\(/,
        while: /while[^\S\r\n]*\(/,
        call: /^[A-Za-z]\w*[^\S\r\n]*\(/,
        stdin: /<<</,
        stdout: /^>>>/,
        seed: /^@/,
        temporal: /^#/,
};

//types?: string, number (float, int complex), array, object, function, null, undefined, flux, lattice, expression

// soft checks; outer  via charCodeAt, interior via cheap regex
// classify is called per-leaf during  resolution so it stays cheap
function classifyValue(value) {
	if (value === null || value === undefined) return "void";
	if (typeof value === "number") return "number";
	if (typeof value === "boolean") return "kleen";
	if (typeof value === "function") return "function";
	if (Array.isArray(value)) return "array";
	if (typeof value === "object") {
		if ("weight" in value) return "kleen";
		if ("tolerance" in value) return "fluxon";
		if ("a" in value && "i" in value && "j" in value && "k" in value) return "quaternion";
		if ("rows" in value && "columns" in value) return "lattice";
		if ("time" in value && "tick" in value) return "timekeeper";
		if ("string" in value) return "string";
		return "object";
	}
	return "unknown";
}

function classify(tokens){
	if (typeof tokens !== "string") return classifyValue(tokens);

	const t = tokens.trim();
	if (t.length === 0) return "empty";

	const c0 = t.charCodeAt(0);
	const cn = t.charCodeAt(t.length - 1);

	if ((c0 === 34 && cn === 34) || (c0 === 39 && cn === 39) || (c0 === 96 && cn === 96)) return "string";
	if (c0 === 91 && cn === 93) return "array";
	if (c0 === 123 && cn === 125) return "object";
	if (c0 === 124 && cn === 124) return "lattice";

	if (t === "void") return "void";
	if (t === "true" || t === "false" || t === "maybe") return "kleen";
	if (t.startsWith("maybe") && t.includes("(")) return "kleen";

	// fluxon: contains ~ not followed by =  (must be before number — 30 ~ 5 starts with digit)
	const tilde = t.indexOf("~");
	if (tilde !== -1 && t.charCodeAt(tilde + 1) !== 61) return "fluxon";

	// starts-with-digit shared between number and quaternion
	const startsWithDigit = (c0 >= 48 && c0 <= 57) || (c0 === 45 && t.charCodeAt(1) >= 48 && t.charCodeAt(1) <= 57);

	// quaternion: digit-start AND ends with i/j/k  (2i, 3j, 7k, -3j)
	if (startsWithDigit && (cn === 105 || cn === 106 || cn === 107)) return "quaternion";

	if (startsWithDigit) return "number";

	if (syntax.varname.test(t)) return "identifier";

	return "unknown";
}

export default classify;