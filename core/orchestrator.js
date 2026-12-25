// Copyright (c) 2026 Satwik Bhusanur
// SPDX-License-Identifier: Apache-2.0

// orchastrate data and commands on the flow

import { invigilate } from "./invigilator.js";
import { state, getPhase, newPhase, currentPhase, allSpaces } from "./registrar.js";
import expression from "../resolvers/expression.js";
import shred from "../resolvers/tokenizer.js";
import punish from "./punisher.js";

function stdout(log) {
	console.log("|||||" + log + "|||||"); // TODO: format properly at production
}

function stdin(query) {
	let input = prompt(query);
	console.log("User input received: ", input);
	return input;
}

function forLoop(expression_text, block) {
	console.log("For loop parameters: ", expression_text + " ===== " + block);
	// TODO: parse expression_text into (var, range/array), iterate, execute block in child phase
}

function evaluate(text) {
	const tree = shred(text);
	return expression(tree);
}

function assignment(name, value, type = "simple") {
	invigilate(name, "identifier");
	switch (type) {
		case "stdin": {
			const text = value.slice(3).trim();
			currentPhase().bind(name, stdin(text), "stdin");
			console.log(
				"Standard input assignment parameters:",
				name + " ===== ",
				currentPhase().get(name),
			); break
		}
		case "simple": {
			value = shred(value);
			console.log("Simple assignment shredded value:", value);
			value = expression(value);
			currentPhase().bind(name, value, "simple");
			console.log(
				"Simple assignment parameters:",
				name + " ===== ",
				currentPhase().get(name),
			); break
		}
				case "compound": {
			let currentValue = currentPhase().get(name).value;
			let operatorCode = value[0];
			let rhs = value[1];

			let resolved = expression(shred(rhs));

			switch (operatorCode) {
				case 43: currentValue += resolved; break; // +
				case 45: currentValue -= resolved; break; // -
				case 42: currentValue *= resolved; break; // *
				case 47: currentValue /= resolved; break; // /
				case 37: currentValue %= resolved; break; // %
				case 94: currentValue = currentValue ** resolved; break; // ^
				default:
					punish(`Unknown compound operator`, "syntax", state.line, name);
					return;
			}

			currentPhase().bind(name, currentValue, "compound");
			console.log(
				"Compound assignment parameters:",
				name + " ===== ",
				currentPhase().get(name),
			); break
		
		}
		default: {
			console.log("Tokenized:", shred(value));
		}
	}
}

function logVars() {
	console.log(allSpaces());
}

export { assignment, forLoop, logVars, stdin, stdout, evaluate };