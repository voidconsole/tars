# utilizing stochastic engines, the collapse function and weighted distributions
december 25 2026, 8:12 PM
i made Spread a proper class in paradigm.js. it has kind ("stoche", "weighted", or "expression"), a payload object that stores what each kind needs, a seed, and a persistent rng that gets lazily created the same way Fluxon and Kleen do. collapse() dispatches on kind. for stoche it calls stoches[name](range, this._rng(), ...params). for weighted it rolls and picks. for expression it checks that the payload value is a Kleen or Fluxon (it was already resolved by the caller) and calls value.collapse(). same rng-reuse pattern as Fluxon and Kleen; first collapse creates RNG.create(seed, configEngine), subsequent collapses advance the same rng so you get independent samples per collapse, same sequence per seed. consistency across all three stochastic types.

the expression form needed helpers, because you can't just call shred and handle on the interior without being careful; the interior could be x + y, 30 ~ 5, maybe(0.3), 30 ~ 5 + 2, or another spread. so i added resolveExpr which is just handle(shred(text)), plus splitTop and firstTopColon which respect quotes and bracket depth so commas and colons inside nested expressions don't get split. splitTop walks the string tracking quote state and []{}() depth, splits only on the top-level separator. firstTopColon finds the colon in weight: value the same way. this matters for weighted spreads like < 0.3: "a, b", 0.7: "c"> where the comma inside the string isn't a separator.

for weighted spreads i parse each chunk by finding the top-level colon. left of colon is the weight (resolved via resolveExpr; expressions work, not just numbers, which follows the general "any expression" principle). right of colon is the value (also resolved). entries get pushed to payload.entries. Spread.collapse() sums weights, rolls rng.next() * total, walks entries subtracting weights until r < weight, returns value. same principle as poisson's weighted sampling in stoches, just simpler.

for stoche calls, i parse the interior as name + optional (...). if there's a paren group, split its contents at top-level commas; first arg is the range [lower, upper] (both bounds resolved via resolveExpr, which means [0, 5 + 3] works), remaining args are params resolved via resolveExpr. default range is [0, 1] per spec. so <uniform> -> uniform([0,1], rng), <uniform([0, 5])> -> uniform([0,5], rng), <gaussian([0, 10], 5, 1)> -> gaussian([0,10], rng, 5, 1). the stoche functions have signature (range, seed, ...params) where extra params are optional, so direct dispatch works without wrapping.

one thing that had to get fixed along the way: Fluxon and Kleen were still doing this.stoche = ... ?? (Math.random closure) and this.seed = seed ?? Math.random(), which means every collapse on an unseeded fluxon was getting a fresh random seed. that's fine for one-shot sampling but it means <x> + <x> gives the same value twice (since each collapse re-seeds to the same thing on a fresh fluxon) instead of two independent samples. the fix was persistent rng on the fluxon/kleen objects themselves; lazy-create on first collapse, pass this.rng to stoche, resolveRNG returns it directly since it's already an RNG instance, and rng.next() advances state. now collapse gives independent samples per call but same sequence per seed, as per our specs. same for decohere; it was also re-seeding every call. and same for Kleen.

the default seed and engine come from tars.json now. config.js reads it, strips the top standalone string and comments (tars.json isn't strict JSON; there's a description line and inline comments), handles the "stochastic_settings:" colon typo, merges with defaults. resolveDefaultSeed() checks config.settings.stochastic_settings.default_seed; if it's false or null or undefined, Math.random() * Date.now(), per the comment in tars.json. otherwise use the config value. configEngine from stochastic_settings.engine goes to RNG.create(seed, configEngine). 

# resolving markov chains and fluxon comparisons
dec 24 2026, 4: 16 AM

so i went ahead and implemented the markov chain from the last log using detector, invigilator and expression

detector.js was a stub. `if (size >= 1) return "mixed"`: literally
useless. replaced with classify().

the design is two-tier:
	- classify (detector.js): soft check, shape only, runs per leaf
	- invigilate (invigilator.js): full regex, runs once per leaf

classify stays cheap because it gets called O(n) times during
resolution. the outer shape is checked via charCodeAt:

	c0 === 34 && cn === 34  -> string with double quotes
	c0 === 39 && cn === 39  -> string with single quotes
	c0 === 96 && cn === 96  -> string with backticks
	c0 === 91 && cn === 93  -> array [...]
	c0 === 123 && cn === 125 -> object {...}
	c0 === 124 && cn === 124 -> lattice |...|

these catch 90% of cases in O(1). regex only runs for the interior,
and only when the shape check is inconclusive (numbers, identifiers,
fluxons, quaternions).

classifyValue() handles already-resolved values without imports. this
matters: detector.js can't import paradigm.js because paradigm
imports registrar which imports punisher which... it's a cycle. duck
typing avoids it:

	"weight" in value  -> kleen
	"tolerance" in value -> fluxon
	"a" in value && "i" in value && "j" in value && "k" in value -> quaternion
	"rows" in value && "columns" in value -> lattice
	"time" in value && "tick" in value -> timekeeper
	"string" in value -> string

so classify stays dependency-free. classify(already_resolved) works
without touching paradigm.js.


invigilate is called once per leaf with (token, type). what it does:
	for each leaf type, run the full regex and punish if malformed.

number: strip underscores, then hex / bin / oct / decimal-exponent.
string: matching quotes + escape form. escapes must be \", \', \`, \\.
kleen: true/false/maybe/maybe(p) with 0 <= p <= 1. parses p and
	checks range.
fluxon: value ~ tolerance shape, optional @ clauses.
quaternion: a + bi + cj + dk, any subset allowed.
lattice/array/object: outer delimiters only: interior structure is
	checked when parsed.
void: literal must be exactly "void".

what invigilate does NOT do:
	- validate assignment operator (: not =)
	- validate compound operator recognition (^: +: -: *: /: %:)
	- validate control flow (if / for / while)
	- validate function call syntax
	- check that fluxon ~= has the right comparison semantics

those are dispatcher-side concerns, not leaf-level. invigilate sees
one token at a time: it can't know what the OTHER operand is. so it
can only check shape, not type compatibility. that's the job of
conformable in expression.js.

noted for later: invigilator is a leaf validator, not a full syntax
checker. structural errors (missing :, wrong compound op) are
caught by dispatcher/parser, not here.


this was the main thing, resolvers/expression.js

the chain maps onto erwin cleanly:
	- erwin(tree) builds { ops: Map(addr -> op), leaves: Map(addr -> token), resolved: Map() }
	- sort ops keys descending -> children (2A, 2A+1) always before parent A
	- for each addr: fetch left = get(2A), right = get(2A+1), op = ops[addr]
	- conformable(left, right, op)
	- resolved.set(addr, operator(left, right, op))
	- return resolved.get(1)

no traversal during resolution: just map lookups. the sort IS the
post-order walk. no padding needed for incomplete trees because the
sort skips gaps automatically.

three-phase per operand:
	1. classify: soft check, cheap
	2. invigilate: full regex, might punish
	3. coerce: string -> paradigm object

three phases, three functions. detection should be cheap, invigilation
can be strict, coercion can be messy. keeping them separate means
swapping one doesn't touch the others.

conformable is the runtime type system. two operands, one op:
	- AND/OR/XOR -> both must be kleen
	- kleen in arithmetic -> type error 
	- comparison -> same type or fluxon↔number
	- arithmetic -> same type or number coerces in
	- '+' with string -> string concat

why two values? because invigilate only sees one operand at a time.
conformable is the only place where A AND B are both on the table.
that's where you can catch "kleen + kleen is a type error": which is
a REAL type error, not just a malformed token.

coerce bridges string -> object. tokenizer produces strings; verb
classes want objects. number prefixes (0x 0b 0o), string unwrapping,
kleen weight extraction, fluxon value~tol extraction, quaternion term
parsing. identifier looks up in currentPhase().get(token).


amidst allat i had totally forgotten about fluxon comparisons. 
when making the syntax i thought this would just return a true or false had values been within their tolerances, but having kleens now, i could turn this into much powerful. a ~= would return a kleen whose weight is equal to the ratio between the intersection and the union of their ranges, because if you consider the probability of  the condition being true over all values of both kleens, this would be the answer.
`weight = |intersection of ranges| / |union of ranges|`

which is correct for `=` and `~=`: the "satisfying region" is where
the two ranges overlap. size of overlap divided by size of union is
the "how much do the ranges coincide" ratio. for [25,35] vs [28,32]:
intersection is [28,32] size 4, union is [25,35] size 10, weight 0.4.
[also i might as well remove ~= because its implicitly implied when using =]

the formula has to be: find the region where the specific condition
holds, find its size, divide by total union size. that's the "% of
all possible (a, b) values where the comparison is true": which is
the probability that a ⊗ b holds when a and b are both sampled from
their respective ranges.

for '!=' the satisfying region is "a != b". complement of '='. weight
= 1 - overlap. (union=0 edge case: two identical points -> equal, not
unequal -> weight 0.)

for '<', '<=', '>', '>=' the satisfying region is 2D: pairs (a, b)
in A_range x B_range where a ⊗ b holds. this is a PROBABILITY over
the product space:

	`P(a < b) = ∫∫_{a < b} pdfA(a) · pdfB(b) da db`

for uniform distributions this has a closed form. working it out:
```
	a ~ U[al, ah], b ~ U[bl, bh]
	P(a < b) = ∫_{bl}^{bh} [fraction of a's < this b] db / (bh - bl)
	         = ∫_{bl}^{bh} clamp((b - al)/(ah - al), 0, 1) db / (bh - bl)
```

the integrand is piecewise:
```
	0 when b <= al
	(b - al)/(ah - al) when al < b < ah
	1 when b >= ah
```

integrating piecewise:
```
	linear strip b ∈ [max(bl, al), min(bh, ah)]:
		∫ (b - al)/(ah - al) db = [(b - al)²/(2·(ah - al))]
		at pHi minus at pLo
		= ((pHi - al)² - (pLo - al)²) / (2·(ah - al))
	full strip b ∈ [max(bl, ah), bh]:
		∫ 1 db = bh - max(bl, ah)
	zero strip: contributes 0

divide total by (bh - bl). that's P(a < b).
```
for '<=': P(a <= b) = 1 - P(a > b). equality is measure 0 for
continuous, so P(a <= b) = P(a < b). but need to be careful: I
implemented as 1 - P(b < a), which by symmetry equals P(a <= b).

for '>': P(a > b) = P(b < a) = probLess(bl, bh, al, ah). symmetry.
for '>=': P(a >= b) = 1 - P(a < b).

point operands: if tolerance is 0, al = ah = a0, bl = bh = b0. then
P(a < b) = [a0 < b0]: just a boolean. width is 0, so the continuous
formulas break down (division by 0). need separate handling. strict
vs non-strict matters for points: a0 < b0 vs a0 <= b0 can differ.

mixed point/range: only one width is 0. the probLess helper handles
this: if w1 = 0 (first is a point), then the answer is "fraction of
b's above a0" = max(0, bh - max(bl, a0)) / (bh - bl). if w2 = 0
(second is a point), then answer is "fraction of a's below b0" =
(b0 - al) / (ah - al) clamped. handled in the helper.

i sanity checked a few random fluxons and it held.


a concern: '<' and '<=' give the same weight for continuous
ranges (since P(a == b) = 0). is that right? yes: per spec, "how
much % is that comparison true": for continuous ranges the region
"a = b" has measure 0, so a <= b is essentially a < b. they only
differ when one or both operands are points.


with that sorted now i can finally hook the actual stoches into fluxons and kleens,

i changed the default math.random to stoche.uniform for reproducibility 
and modified that coerce fluxon now parses @ clauses. token regex changed from
   `/value ~ tolerance/` to `/value ~ tolerance (rest)/`. rest is
   split by `@`. each clause is either:
   	- a distribution name: uniform / closedUniform / gaussian /
   	  exponential / poisson -> sets stoche
   	- a seed literal: "string", number, 42n, true/false, void
   	  -> sets seed

note: stoches functions have signature (range, seed, ...params)
with default params. Fluxon's stoche has signature (range, seed).
extra params are optional -> direct reference works

parseSeed() handles: quoted strings (strip quotes), true/false
(bool), void (-> null), 42n (-> BigInt), numbers via Number(), and
falls back to string.

few bug fixes:
number comparisons returned JS booleans. `A === B` returns `true`
or `false`: classified as "kleen" via classifyValue (typeof boolean)
but the object isn't a Kleen (no .weight, no .collapse()). downstream
could break: `(1 == 2) AND true` would try `kleen.and(true, ...)`
where true is not a Kleen. fix: return `new paradigm.Kleen(A === B
? 1 : 0)` for all six comparison ops.

then Ring.power(n=0) returned A, not identity. `for (let i = 1; i < 0;
i++)` doesn't loop -> result = A. fix: `if (n === 0) return new
Quaternion(1, 0, 0, 0)`. also added n < 0 handling: `power(A.inverse(),
-n)` since inverse of A^|n| = (A^-1)^|n|.

and in coerce fluxon dropped @ distribution and @ seed. regex only
matched `value ~ tolerance`, throwing away the `@ gaussian` part
silently. fix: extended regex, split on @, parse each clause.

kleen comparisons are computed based on their weights. 


also, i took care of the spread operator in invigilator and detector, and <> ignores spaces inside (which makes it sort of harder to implement, in the obviousComparison).  

i also made the StandardOutput return proper values.
i ran the test code and it was for like the first time since its development, it felt anything like an actual programming language. completely surreal. the moment when i just defined numbers as quaternions and just casually operate on them is just soooo satisfying to watch. 

---

# tokenizer, shredder and erwin schrodinger
dec 19 2026, 02:58 AM

so at this point i needed a tokenizer, to separate expressions into tokens and identify them so that i can further process them. 

I was thinking about how to  recursively produce tokens given an expression.

firstly, just split the strings on delimiting operators (+, -, ^ , *, /), but a problem we run into is inside strings, and handling brackets. i didn't have to struggle on either of these for I had solved them already in the making of the parser, so I used the bracketmatcher in the parser here to check of well bracketedness, though much simpler. and the string pass was essentially the same. Then, i nested these split lists had there been a parenthesis. only () were considered for nesting, as per the syntax. thus the rest was ignored. So ideally what it should output is a nested list of expressions which are strings, separated by an expression. also each list has a length of 3. I realized this is much more like a binary tree, where we go recursively node/nest-wise, and then each node has an operator and two elements which are to be operated on. This is a binary tree representation, and I thought I would make a binary tree class and then recursively climb up from the bottommost layer to the topmost. The 3 element thing can also work as a filter, for every list must be of exactly 3 elements, i.e., `[left, operator, right]`, where the left/right may be direct tokens or another expression list, and thus any list not of size 3 would be an invalid expression. Though, for this to work, I would have to sequence multi-operation expressions by their precedence, so 1 + 3 + 2 + 4 , should become a predictable nested list of [[[1, +, 3], +, 2], +4] following left to right or such. this was the `shredder`.
one of the things that was annoying in making this shredder was > and <.
I only realized that what I did during the parser was just move the problem ahead for me now to solve it. either way, its so troublesome because, the collapse operator <> works as a bracket, as `<xxxxx>` where xxx can be one of the random distribution functions with their custom parameters (so any fixed match would not solve it) or it can be the custom distribution <1:A, 2:B, 0.5:C> type where 1,2,0.5 are weights and A, B and C are any possible values. a regex match would be very expensive. The problem was that, given a `A < B OR C > D` in this code, the shredder has no way of telling whether to push `< B OR C >` as a token or break expressions with  `A < B` with boolean OR with `C > D`. cant really check for delimiters inside the <> for the parameters of the distribution may contain their own expressions. the only way to say for sure, was to complete read and understand the thing inside <> and decide if it was that or a comparison. that was a step that was supposed to be processed over AFTER the tokenization, along with other semantic extraction for other datatypes (in invigilator and detector), and now i had to write it here, like a single edge case duct tape patch and i hated it. then i had the insight that since i was going write the invigilator code for the distribution inside, i just saw if there is a > following a <, and if it did, then invigilate everything in between, under the type `probability distribution`, and because invigilate returns an error for wrong types, we just try to catch that error here, for if there is an error means to interpret it as a comparison, and if not, then proceed to have it as a token. this was rather a bootstrap paradox type idea, XD, referencing an element that is going to yet exist in the future. a very messy problem fixed at the cost of running a check twice, and it does not affect much performance for it does not loop over the distributions. perhaps later had i needed it faster, i could cache invigilation results and reuse. inappropriate comparisons would be flagged and punished anyway. another this was considering and resolving associativity and precedence. i made a precedence tree and followed it, and made default as left associative. except for ^, i made it right associative, following math conventions. I I had not yet had to deal with commutativity (fortunately), for it does not matter here. but in the next part of the tokenizer, I would have to find a way to resolve the conventions for Left * right and right * left, for both quaternions and matrices are non-commutative and follow different conventions. for the non-binary multiplication i chose LTR associativity over both, succumbing to user convenience and reliability over conventions.

I recall reading an article somewhere where writing in Postfix expression helps, so I quickly jotted down a few conversions from the regular notation to the Postfix notation. Then, of course, I realized it didn’t matter much in terms of compute; it just provided a direction for us to write with. Although, it would be quite helpful in tackling the precedence problem. But in the insight of writing in this notation, I had an idea. I realized I could keep track of the position of where we are in the nested loop by writing as element number 1 (first operator) as 0, element number 2 (smooth operator) as 1, and the operator was the node. Since every sublist and subarray has a size of 3, the first element has a value 0, the second has a value 1, third we don’t care because that’s just the operand. We can just store that as it is. So what I realized was I could represent the whole location in a single binary number, where any nest would be a step down with a trailing digit. If it is the second element, then we go one step down, so we just multiply by 10. If it’s on the second element, we multiply by 10 and then add 1. for example, in [[[1, 3,  +], 2, +],4, +], 3 is just 001. So it’s like two levels deep, both in the first node, 00 then second element, so 1. In post fix notation, this actually becomes the exact index of the element in the nested array! (when interpreted as a string and read left to right fetching indices). Then, I realized we could store this in a separate array, a single flat one-dimensional array where each position is this binary number in base 10, corresponding to the token the binary number (lets call this the address) points to. I had just compressed a binary tree into a flat hashed array. I had goosebumps. My heart was racing. I was thinking merely in terms of 1s and 0s in walking the binary tree, but now as a flat list, traversal would be so much more efficient. I just had to locate and mark the elements first to last, and the deepest element on the left side, would be the first element. 
![image.png](https://cdn.jsdelivr.net/gh/voidconsole/assets/2026/12/26/183-1798234115270-s3d1jw.png)
then was the question of where do I store these operations. But then I realized the number of operations are equal to the number of lists made, and that could easily track. There was a problem I ran into, which was keeping  lists of 0s and 1s. How do I keep track of a bare element and a nested element? This method was assuming that every sub-list is of the same size. Then I realized I just have to fill 0s. And how do I know the number of 0s to fill? Since I already run this conversion from binary to postfix, whether or not that is necessary, compute the maximum number of depths, and then multiply every single element by that depth so that all of the bits are of the same size. Then we just go from bottom to the top, and all of the things are sorted. The next problem would be where we keep the operators. Then I realized the operator could just be the nth bit. The nth bit is the operator. For the first operator, we just store it in the first position, whether it’s plus, minus, whatever it is. We can have another list which stores simply the operators, and its index are essentially the nth bits.

After a while randomly i had another exciting insight, instead of doing all that, just add a 1 as a leading digit to the address and immediately all problems of collisions are taken care of.  thus the address now has a leading 1. 

We store operators in another array, which is any operator has the same number of initial bits and only differs in the last bit. Then I realized that's just the same number of bits as the number of operands, but then 1 bit less. So if the number of elements is 2 to the n, this would have 2 to the n minus 1. That would be the number of bits we need. So if the operands would take 12 bits, we need an array of 10 bits to store all the operands, the positions of the arrays. Then we could simply map the element to the corresponding initial bits, compute the last final 2 bits, and that would have allowed us to solve it.

again, i realized that was stupid and randomly sketching trees made me realize i had overlooked a much much more elegant solution. the non-leaf nodes of the binary tree can store only the operators, and thus in the hashmap array only the positions with the leaf nodes will be filled, and rest of the array would be empty. the empty spaces are exactly where the operators would go. and assigning a leading 1 to the earlier number gave us a number from 2 to 2^n - 1 (when converted to decimal) where n is the depth of the deepest node, and in this order, i noticed that the operator's address is EXACTLY half the value of the lhs of the operands it is supposed to operate on. thus, in the hashmap, the way to resolve a tree is start from the last element, (which always has the address 2^n - 1 -2k) then take the element before it (2^n - 2k - 2), whose address is always even, for its the first child of a node. now finding the operator that connects these two is located exactly has the address (2^(n-1) - k - 1).
thus operating the two operands with this operator will result in a value, and we store that in (2^(n-1) - k - 1), the same slot at the operator. this removes 2 elements at the end of the array, increasing k by 1. so the last element would now be at (2^n -1 -2(k+1)) and its supplimentary operand at (2^n -2 -2(k+1)) and operator at (2^(n-1) - k - 2), and so on until only one element is left. this happens when 2^(n-1) - 2 = k

i was implementing it and halfway i realized that to build this flattener i had to walk the tree, at which point i could resolve the tree directly.
i used a recursive ascend to walk it, which is what i was trying to prevent. 
thus i thought, instead of generating the tree in the first place, i thought I would integrate this flattener in the shredder itself, producing a flat list from the start itself.

but lazy to rewrite the long shredder again with this flatmap, i had another stunning idea: to not travel a tree or map at all. we just use the current produce, and instead of trying to create another way to access or walk it, perform conversions and after that resolutions, we ASSUME that an imaginary flat list already exists. and because of the flatmap resolution algorithm i created above ((2^(n-1) - k - 1) as operator) and the insight that in postfix the address stores the index of element after removing the leading 1, we resolve this imaginary flat list. (lets call this flat list erwin for now, cause thats what he did with imaginary numbers in his wave eq, and cause schrodinger is too big to type each time) 

so erwin has a length equal to the number of elements in the original tree (and that is the only thing we need from the tree and costs no extra compute over the current shredder). 
therefore when resolving erwin using the algorithm, first step would be to get the last element which is done cause of the length.
so once we have the index of the last element, we convert it to binary, then parse it as a string or array, remove the leading one, and then access the original nested postfix tree using that.
perhaps create an helper function that takes the index, does all that, and returns the element. so if the index is 13, then 13 -> 1101 -> `expressionArray[1][0][1]` would return the element. so we just perform the fast flatmap resolution algorithm on erwin, and instead of accessing and assigning elements by index directly from erwin, we pass that index to this function, and proceed with the algorithm. this saves us the nasty binary tree traversal, and the nasty conversion to flatmap, being more efficient than both of them. nonetheless, an integrated shredder which returns directly in the flatmap style is slightly more efficient, and I will replace it once more integral parts of the language are developed.

i implemented it in tokenizer.


the dispatcher and orchestrator had a few logic bugs, patched them, and took account of the compound assignment, resolved directly in the orchestrator therefore no need for invigilation.

further built the markov chain for resolving an expression and generalized. 
![image.png](https://cdn.jsdelivr.net/gh/voidconsole/assets/2026/12/26/183-1798234111405-bs1pzt.png)


_Fri, Dec 20, 02:58 AM_

---

# building the stochastic engines
12 dec 2026, 12:01 PM

the `stoche` slot on fluxons and kleens was still wired to `Math.random()`. that is enough to see something on screen but useless for simulation; cannot reproduce an experiment, cannot give each particle its own stream, and cannot swap distributions without rewriting the generator.

so i split it in two: a source of random bits, and a layer that turns bits into distributions. two files, `core.js` and `stoches.js`, under `stochastic/`.

first the bit source, i needed to make an RNG (extreme fun)

a distribution does not care how the bits were made, only that there is a stream in a known interval. so the shared interface is `RNG`:

```js
const random = new PCG32('fluid-experiment')
random.nextUint32()   // unsigned 32-bit integer
random.next()         // float in [0, 1)
random.nextClosed()   // float in [0, 1]
random.normal()       // standard normal sample
random.exponential()  // exponential sample
```

`RNG` is the base class. concrete generators implement `nextUint32()`; the base handles float conversion, bounded integers, box-muller normal, and exponential. the distribution layer then accepts any `RNG` without caring which algorithm is underneath.

the float conversion is `(hi * 2^27 + lo) / 2^53` where `hi = nextUint32() >>> 5` and `lo = nextUint32() >>> 6`; two 32-bit calls give 53 bits of mantissa, all 53 bits of a double's significand. `nextClosed()` is just `nextUint32() / 0xffffffff`, one call. bounded integers use rejection sampling against `Math.floor(2^32 / span) * span` so there is no modulo bias; the `do { v = nextUint32() } while (v >= limit)` loop.

box-muller: `first = 1 - next()`, `second = next()`, `radius = sqrt(-2 ln first)`, `angle = 2π second`, and both `radius cos angle` and `radius sin angle` are outputs. the second one is cached in `this.normalCache` so the next `normal()` call returns it without doing any work. `exponential()` is `-ln(1 - next()) / rate`, which is the inverse CDF.


i wanted a few generators that are genuinely different, on speed and quality and i went with:

### Mulberry32
smallest. one 32-bit state word. per call: `state += 0x6d2b79f5`, then two multiply-xorshift rounds with masks `0x9e3779b9`-style constants baked in. default when i just want a tiny generator. state space is 2^32, a hard limit; no string seed grows it.

### PCG32
64-bit LCG state with an output permutation, 32-bit output. state update is `state = state * 6364136223846793005 + increment` mod 2^64, increment odd. output is XSH-RR: take the top bits, xor-shift them, then rotate by the top 5 bits of the previous state. the rotation comes from the state itself, which is what gives it the "permuted congruential" name. stream selector is the increment; sequence `54` is the default because that's the reference. seeding: one discarded output after setting the increment, then `state += seedValue`, then another discarded output. reference seed `42`, sequence `54`, gives `2707161783` first. `BigInt` for exact 64-bit arithmetic; clear, not necessarily fast.

### Mersenne Twister / MT19937
the established one. `Uint32Array(624)` of state, plus an index counter. twist runs when the index hits 624: for each word, combine with the next word's top bit, shift, xor with a constant `0x9908b0df` if the low bit was set, xor with the word 397 positions ahead. temper on output is four rounds of shifts and masks (`>>>11`, `<<7 & 0x9d2c5680`, `<<15 & 0xefc60000`, `>>>18`). period 2^19937 - 1. checked against the published seed `5489` sequence; first five values `3499211612, 581869302, 3890346734, 3586334585, 545404204`; and against the output after 10000 values, which exercises the twist boundary rather than just the first batch of 624.

### xoroshiro128**
two 64-bit state words. transition: `s0, s1 = s1 ^ s0`, then `s0` rotated left 24, xored with `s1`, xored with `s1 << 16`, and `s1` rotated left 37. output scrambler `**` is `rotl(s0 * 5, 7) * 9` mod 2^64; one multiply, one rotate, one multiply. state must not be all zero (the xoroshiro failure mode), so the seed is expanded through SplitMix64 into the two words, which guarantees non-zero. `BigInt` again, same reason.

### Oblivion
the custom chaotic one from may. `obfuscate(seed)` returns a **1024-bit** binary string, not 32; the loop inside runs 32 times, each appending 32 bits. so `parseInt(bits, 2)` on the whole thing is useless (float precision). the RNG buffers the string and serves 32-bit chunks: 32 `nextUint32()` calls amortize one `obfuscate()` call. the seed sets the starting offset into the sequence, so a fixed seed still reproduces and a random seed still diverges. registered as a selectable engine too.

## the seed problem

i first wanted a hash that never collides. impossible: infinitely many strings, finitely many outputs. no mixer gets around it.

so two ideas, kept separate:
- `hashSeed64()` compresses a seed value into a fixed-width integer. FNV-1a style; start at `0xcbf29ce484222325`, xor each byte in, multiply by `0x100000001b3` mod 2^64. strings go in as 16-bit code units low-byte-first, with a type tag byte (`0x53` for strings, `0x42` for booleans, `0x4e` for null) so `'0'` and `0` do not collide. non-integer numbers go through a `DataView` on the IEEE-754 bytes so the float bits hash directly rather than the decimal string. deterministic, but strings can collide.
- `SeedSequence` makes a bounded sequence of distinct seeds. the no-collision guarantee lives here.

```js
const seeds = new SeedSequence('fluid-run-01', 10000, 32)
const first = seeds.next()
const second = seeds.next()
```

the guarantee is mathematical: add the index to a fixed master mod 2^w, then apply a bijective w-bit mixer. addition mod 2^w is a permutation. the mixer is SplitMix64's output permutation for 64-bit; add the golden-ratio constant, then two `(x ^ (x >> s)) * odd` rounds, then a final shift-xor; every step is invertible (odd multiply is invertible mod 2^64, xor-shift is invertible). for 32-bit it is `mix32`: add `0x9e3779b9`, then two multiply-xorshifts with constants `0x21f0aaad` and `0x735a2d97`. distinct indices give distinct outputs, as long as capacity ≤ 2^w.

the boundary: the guarantee holds inside one `SeedSequence`. two master seeds can still hash to the same 64-bit key. and a 32-bit generator must take 32-bit seeds or the upper bits get thrown away; `Mulberry32` and `MersenneTwister` truncate `seedValue & 0xffffffffn`, so passing them a 64-bit seed from a 64-bit sequence silently collapses the guarantee.


for turning the bits into distributions, or what i call stoches:

all of them use one interval convention, `[lower, upper]`

### uniform
`lower + random.next() * (upper - lower)`. `closedUniform` uses `nextClosed()` so both endpoints are representable. still a finite 2^32 grid, not continuous.

### gaussian
box-muller in the shared generator gives standard normals, cached second value. `gaussian()` applies mean and std; defaults are interval centre and width/6 (roughly ±3σ). the bound is real: rejection sampling accepts only in-range values. that makes it a truncated normal, not a clamped ordinary gaussian; clamping would spike at the boundaries. trade-off: far-out means make acceptance unlikely, so there is an attempt limit of 10000 and a punish.

### exponential
inverse CDF of exponential conditioned on the interval. unconditioned it is `-ln(1-U)/λ`; conditioned on `[lower, upper]` the CDF over the interval is `(1 - e^{-λ(u-lower)}) / (1 - e^{-λ(upper-lower)})`, so `u = lower - ln(1 - U * (1 - e^{-λ(upper-lower)})) / λ`. the implementation writes the total mass as `-expm1(-scaledWidth)` where `scaledWidth = λ * (upper - lower)`, and the inverse as `-log1p(-U * mass) / λ`; both `expm1` and `log1p` are the numerically stable forms for small arguments, so narrow intervals do not lose precision.

### poisson
discrete. the interval is integers only. i first tried direct factorial probabilities; overflow. log-factorials; subtracting huge log values loses precision in tails. so adjacent ratios anchored at the mode: weight ratio to k+1 is λ/(k+1), to k-1 is k/λ. concretely, `logWeights[mode] = 0`, then walk up and down filling `logWeights[k] = logWeights[k±1] + ln λ - ln k` (or the inverse). exponentiate relative weights into a `Float64Array`, sum to `totalWeight`, draw `target = rng.next() * totalWeight`, linear scan the cumulative sum. mode stays at zero log-weight so the largest weight never gets huge, no catastrophic subtraction. the whole thing is O(interval width), with a 1,000,000 cap on width because direct sampling is the strategy.


to use these engines, theres two ways: pass a seed (fresh generator per call, repeats) or pass an `RNG` instance (consumes state, for sequences).

```js
uniform([0, 10], 42)           // same every time
const r = RNG.create('particle-17', 'pcg32')
uniform([0, 10], r)            // advances r
```

Mulberry32 is the default when a plain seed arrives. pass an explicit PCG32 / MT19937 / xoroshiro / oblivion when the generator matters. `createRNG(seed, algorithm, ...params)` looks the constructor up in an engine table and instantiates; algorithm can also be a constructor directly if someone wants to pass a custom one.


note to self:
- none of these are cryptographically secure. simulation and reproducibility, not secrets.
- `hashSeed64` is deterministic, not collision-free for arbitrary inputs. use `SeedSequence` for a bounded guarantee.
- Mulberry32 and current MT19937 take 32-bit seeds; PCG32, xoroshiro128**, and oblivion take 64-bit.
- PCG32, xoroshiro128**, and oblivion use `BigInt` in the hot path. benchmark before assuming it is fast.
- gaussian is truncated by rejection, poisson is conditioned on the integer interval. those are the semantics.




I moved the statistics engine i made from earlier to its analytic folder (albeit added more metrics), and wrote a quick benchmark against `Statistics` to sanity-check every engine. 

what to expect for a uniform source on [0,1):

- **mean** ≈ 0.5, **variance** ≈ 1/12 ≈ 0.0833, **stddev** ≈ 0.2887
- **skew** ≈ 0, excess **kurt** ≈ -1.2
- **mad** ≈ 0.25, **autocorr(1)** ≈ 0
- **diff std** ≈ √(1/6) ≈ 0.4082, since Var(X - Y) = 2·Var(X) for independent X, Y
- **chi²(10)** should sit around df = 9; p = 0.01 is 21.67, so anything comfortably under that is consistent with uniform

with N = 100 000 the numbers should be tight enough to spot a real problem. a few points of drift on mean, or an autocorr in the 0.01 range, is noise. anything bigger is an attractor, a short cycle, or a bug in the mixer.

oblivion is benchmarked at 10 000 instead of 100 000: each `obfuscate()` call is 32 iterations of a 4-round hash, so the sample count comes down to keep the runtime reasonable. throughput will look much worse than the rest for the same reason, but that is the cost of the chaos, not a regression.

throughput is there mostly to catch surprises. mulberry32 should be the fastest, bigint-based ones (pcg32, xoroshiro) noticeably slower per call, oblivion slowest. if the ordering ever inverts something in the hot path changed.


# defining operations on fluxons and timekeeper definition
2 dec 2026, 04:21 PM

i started working on the fluxon data type, and before writing any code i had to figure out how operations actually behave on it. for now, assuming just real numbers (perhaps i'll support quaternions as fluxons in v2), a fluxion is a function from R^2 to R^2; basically `F(A, C) = A + g(C)` / `(A, C) -> (R, R)`, pairing a central value with a tolerance. 
as stupid first guesses `F(A, C) ± F(B, D) = F(A ± B, max(C, D))` , `F(A, C) * F(B, D) = F(AB, C + D)` and `F(A, C) / F(B, D) = F(A/B, C + D)` as to start brainstorming.

addition and subtraction were simple enough to figure out. intuitively i thought you'd just pick the higher of the two tolerances (or use `max(C, D)`) (for i was thinking in terms of errors, a larger error clearly supersedes the smaller one), which turned out to be wrong; both tolerances add up; `(A + B) ± (C + D)` for addition and `(A - B) ± (C + D)` for subtraction (`max(A, D) - min(C, D)` was a random idea, obviously incorrect). i tried writing `A ± C` as a function and treating fluxons like complex numbers where the value is the real part and the tolerance is the imaginary part. that held together for addition, where combining components matches `(A + B) ± (C + D)` but uh subtraction slipped.

multiplication and division broke both shortcuts immediately. first i thought maybe the product would just be the product of the values with the errors added up, which didn't survive testing. treating them like complex numbers blew up on multiplication too because imaginary cross-terms flip signs with `i^2 = -1`, giving a negative sign that is definitely not what happens to tolerances, and vector-style rules turned into a mess of ideas.

so instead of guessing, i moved to closed intervals: `[A - C, A + C]` and `[B - D, B + D]`. for `5 ± 2` (`[3, 7]`) and `7 ± 3` (`[4, 10]`), addition gives `[7, 17]` (`12 ± 5`), subtraction gives `[-7, 3]` / `[-2 ± 5]` depending on order, and interval multiplication `[3, 7] * [4, 10]` gives `[12, 70]` (`41 ± 29`). on the scratch sheet i first wrote `AB + CD ± (AB - CD)` with a big `X` next to it because it failed sanity checks. pushing to larger numbers with no common factors; `[6, 14] * [17, 21]` -> `[102, 294]` -> `198 ± 96` (and the `16 ± 14` with `17 ± 21` notes where the exact endpoints are `[2, 30]` and `[-4, 38]`, so i need to re-run that case cleanly); led me to work backwards to:

```text
(A ± C) * (B ± D) = (AB + CD) ± (AD + CB)

```

that's only exact as a closed `center ± tol` rule on non-negative intervals where `(A - C)(B - D)` is the min and `(A + C)(B + D)` is the max (so the old `AB - CD` guess only looked plausible in special cases where `AD + CB` lined up with `AB - CD`, and sign flips break the shortcut).


division is uglier because you're dividing by an interval and end up with four candidate ratios (assuming `0` isn't in `[B - D, B + D]`):

```text
(A + C) / (B - D)
(A + C) / (B + D)
(A - C) / (B - D)
(A - C) / (B + D)

```

unlike multiplication where the positive corner often dominates, division doesn't have one fixed winner. under `A > C >= 0` and `B > D >= 0`, the bounding interval is `[(A - C)/(B + D), (A + C)/(B - D)]`, and averaging/half-differencing those endpoints gives:

```text
value     = (AB + CD) / (B^2 - D^2)
tolerance = (AD + CB) / (B^2 - D^2)

```

comparing that to textbook physics error propagation makes it obvious why i didn't just copy it; standard `ΔZ / Z` approximations drop a term and lose one of the last pieces outside small perturbations.

for the general case without `A > C` and `B > D`, trying complex numbers, geometric algebra, and cauchy's identities still couldn't lock down a single closed-form maximum because the ordering shifts with the inputs. in code, computing all valid candidates and taking the min/max is a bit of extra compute, sure, but it beats maintaining a tangled wall of sign branches that costs about the same in the end.

this range idea worked perfectly for addition or subtraction, but for multiplication or division you need to modify it a little to find the minmax separately amidst the 4 combinations, and pick the true minimum and maximum therefore find the midpoint as value and the difference between midpoint and extreme as the tolerance. 

another very very crucial thing is the distributions. the above things were derived assuming uniform distributions, but since they can be any of the probability distributions (gaussian, perlin, exponential, etc) we cannot simply add the distributions of the two. If both of the fluxons have non-uniform distributions, we need to create a combined distribution. for some, like gaussian + gaussian it is straightforward enough, because the resulting is also a gaussian which needs to be renormalized, however for other combinations need an explicit function operator engine, i'm guessing operating through analytic convolutions and then renormalizations. that said, i haven't yet developed the analytic side of the language, and i think its best suited to resolve this then, where the solution is simply using the already built function operators. thus for now, i set a simple precedence rule, where if there is no stoche present for either, then uniform is used and no problems arise. if one of them has a stoche then that stoche remains but rescale the endpoints over the new extremes after combination. and if both have non-uniform stoches, then left precedes the right one, extending over the new extremes. i'm aware this is very crude, but any hasty patchwork done without proper distribution convolutions and renormalizations would leave jarring and unpredictable behaviour at the boundaries and the discontinuities would not be preferred in any practical setting. therefore for all practical reasons, this crude precedence will be the combining algorithm, until the analytic part of the language is developed.

i added this in the Ensemble class, for a set of microstates sounded an apt name. i also added gaurdrails for division by zero, had it been in the interval, and that tolerance can only be non-zero. 

i also worked on the timekeeper, essentially an object which stores a increasing tick count once started, at a specified dt, using a setInterval() clock which ticks at a specified frequency. much like a stop watch which can also be sped up or slowed down and multiple can run in parallel, and the size of the second can be changed. i added a terminate which clears the interval, while a pause does not. it also holds the current state of the clock.  

---

# from {0,1} to [0,1] as Kleens extend booleans
_Thu, Nov 25, 06:04 AM_

for the booleans, (but it really is not that now, for its true, false and everything in between. i chose the word `kleen` honoring Cole Kleene's work)
initially i thought of making a 3 value system, with true, false, and maybe(p) with weights p. but soon i figured that was redundant and all i need is a single value that holds the weight, and 1 is just true, 0 is false, and any number p in (0,1) is `maybe(p)` and so 0.5 is just `maybe` and thus those become external shorthands, internally it can just be a number.
![image.png](https://cdn.jsdelivr.net/gh/voidconsole/assets/2026/12/25/180-1798194039458-j8xf3s.png)
i worked out the truth tables for this, firstly I just made them for true and false, for AND, OR and NOT. then i extended it for any weight p. NOT was the simplest, `NOT p` gives `1-p`. then for the AND, `0 AND p` would be would be 0, and ` 1 AND p` would be p. then for the `p AND q` i figured it would be p*q, for `0<p,q<1`. it was at this point i realized that my weighted kleen object is isomorphic to the probability function operating on a space [0,1] and therefore codomain [0,1] and therefore the sigma-algebra field corresponding to the weight space (though that correspondence is homomorphic), and kolmogorov's axioms would apply. however, we only need it for the algebraic structure.
thus for such a function k:[0,1] -> [0,1], 
```
NOT k(p) = k(1-p)
k(p) AND k(q) = k(p*q)
k(p) OR k(q) = k(p + q - p*q)
```
these hold for p and q are independent

i also thought it would be handy to have XOR as well, but somewhere i had stumbled into a contradiction for i was getting a different expressions had i used ORs and ANDs, [`(A OR B) AND NOT(A AND B)`] which i could recall from xorbit (back when i was designing the schematic of a 16-bit binary calculator built only from transistors, without any knowledge or resources but a pen and paper), against if i had used set theory subtracting the intersection from the union. the mistake was that i forgot i was working on sigma algebra and difference here corresponds to the set difference, and ofcourse when i used that definition, both returned the same expression.
`k(p) XOR k(q) = k((p + q - pq)(1 - pq))` or
`k(p) XOR k(q) = k(p + q - pq - ppq - pqq + ppqq)`
for a quick sanity check i plugged in p,q from {0,1} and it made sense, the wrong formula as well. but then i plugged p,q = 0.5 and this was just wrong? giving 0.5625 while the answer is 0.5, and the wrong method was giving the right answer? i re-read my math and it was ofcourse  because of multiplying dependent events. ofcourse it was. while p and q are independent events, p OR q and p AND q are not independent. this was an error i made in both derivations and thus both matched. i fixed it taking dependency into account and both were again agreeing with each other, and this time true. giving :
`k(p) XOR k(q) = k(p + q - 2pq)`, which was what i had initially called wrong. i would still call it wrong though, for that was an accidental correct solution based on incorrect assumptions.
either way, this was a more elegant formula.

i also wanted to extend the property of the commutative monoid over convolution and connect it to the matrix convolutions, perhaps I'll look into it in v2. 
this duality between algebraic objects and datatypes is quite fascinating.

i created the Kleen class, defining the k function, in paradigm.js and the Sigma class in processor.js carrying the aforementioned operations, Kleens being closed  over all of them. i made the runway stochastic engine as Math.random range over bounds, but this should never happen for there must be a stochastic engine at all times, even as default. i also made the collapse condition as X < p where X is generated by stoche in interval [0,1). this was made because consider when p is equal to 0, then in the case where X = 0, it returns true which is false because maybe(0) is always false. normally there would be a problem with p,X =1, but we define stochastic engines to be [0,1). Initially when I saw such a distribution choice in javascript default math.random(),  i was enraged, but now I think i understand the reasoning of why they would do it. (and also because random list selections)

this choice also keeps p=0.5 perfectly unbiased, for `|[0,0.5)| = |[0.5, 1)|`


---


# creating an adaptive punisher
nov 19, 2026
i was annoyed by the punisher's error boxes getting destroyed into a visual mess had the text been too long or the terminal too small, or extra space left if it was too wide. so i decided to make the punisher much smarter, by accessing the terminal profiles, deno, node, or whichever, get the max width and compute the number of border dashes w.r.t to that, and also textwrapping based on the same. this was an instant win, i could get errors, which are clean and work everywhere. 

# expanding lattice operations in paradigm and processes
nov 15, 2026

spent this session going all in on `Lattice` across `paradigm.js` and `processor.js`, really figuring out how lattices should be stored, where operations belong, and how the math actually runs under the hood. i already covered the builder groundwork earlier, so picking up right from there: i wanted a clean split between the lattice representation itself in `paradigm.js` and the operational engine in `processor.js`, which i decided to call `Module` alongside `Ring`. the whole intuition was keeping `Lattice` focused on what a grid is, its dimensions, type, `get` and `set` access, `display` formatting, and intrinsic or matrix-level stuff like `trace`, `det`, `rank`, `inverse`, and `adjoint`, while putting multi-lattice and transformation operations like `add`, `subtract`, `multiply`, `convolve`, `cut`, `transpose`, `reverseRows`, `reverseColumns`, `rref`, `find`, and `count` into `Module`. i was still weighing where `adjoint` truly belongs, whether on `Lattice` or over in `Module`, and thinking ahead about extending lattices beyond plain `Number`s to quaternions and non-numeric entries like `Void`.

on the storage and indexing side, i stuck with flattening `source` via `source.flat()` into a single 1D `this.data` array and mapping `(m, n)` to `m * this.columns + n`. doing that in one dimension keeps things straightforward and lets me think about typed arrays for numeric lattices later, while `get` and `set` give me a single place to enforce bounds checks (`m >= this.rows || n >= this.columns`) via `punish` and downgrade `this.type` to `"mixed"` whenever a non-number gets written into a `Number` lattice. i also ran into a snag on `set` where calling `this.display()` inside `punish` isn't ideal without a source file, and in `Module` methods like `add`, `subtract`, `multiply`, and `convolve` i noticed `this.display()` was being called on `Module` instead of `M.display()`. mixing `this.source`, `this.data`, and `get`/`set` across older drafts also showed why keeping `this.data` as the single source of truth matters, though i still have rough edges to patch in `Module`'s `add`, `subtract`, and `multiply` where `K.type` was checked or `.add`/`.multiply` was assumed on elements and `input`. so i fixed that.

for the linear algebra algorithms on `Lattice`, i went with non-destructive copies (`this.data.slice()`) so running math never mutates the underlying `this.data`. for `det()`, i used Gaussian elimination with partial pivoting: walking column by column, finding the row below with the largest magnitude `|A[j * n + i]|` to improve numerical stability, returning `0` if the pivot candidate is below `1e-12` (singular), flipping `det *= -1` whenever two rows swap, multiplying `det` by the diagonal pivot, and eliminating entries below the pivot row. `rref()` follows a similar row-reduction flow across `m` rows and `n` columns, normalizing each pivot row by its leading value and clearing above and below the pivot so `rank()` can simply reduce to RREF and count rows containing any entry with `|x| > 1e-12`. for `inverse()`, i built an augmented `n` by `2n` matrix with the identity block on the right, pivoted and row-swapped with the same `1e-12` singularity guard calling `punish`, normalized pivot rows, and eliminated across all `2n` columns so slicing `row.slice(n)` yields the inverse. and for `adjoint()`, for `1x1` i returned `[[1]]`, while for larger square lattices i wrote a helper to build each `(n - 1) x (n - 1)` minor sub-lattice, compute its determinant via `.det()`, apply the alternating sign `(-1)^(i + j)`, and transpose it into `adj[j][i]` while guarding against `-0`.


adding `convolve(A, K, stride = 1)` in `Module` was a big piece of the session, validating that both `A` and `K` are `Number` lattices, checking that `stride` is a positive integer, computing output `rows` and `cols` via `Math.floor((dim - kDim) / stride) + 1`, rejecting kernels that exceed input bounds, and flipping the kernel indices (`(K.rows - 1 - ki)` and `kc - 1 - kj`) while accumulating products across `A.data` and `K.data`. this followed from [spark #170](https://github.com/voidconsole/dimensionless/issues/170). alongside that, i pulled in `cut`, `transpose`, `reverseRows`, `reverseColumns`, `rref`, `find`, and `count` on `Module`, using `M.get` for grid slicing, flipping, and predicate searches/counts, and keeping non-destructive copies in `rref`. performance stayed in the back of my head the whole time, especially spotting how allocating `new Quaternion(0, 0, 0, 0)` inside `Module.multiply`'s inner loop will hurt speed and how flat-index math vs. object allocations plays out as lattices get bigger. i went with the flat array untyped for internal representation. 


i also added a quaternion power operator, simply multiplying by itself that many times. however need to consider non-natural powers yet. 
i kept rref in paradigm because rank depended on it, and adjoint was there too but theres just a gray zone for which operation stays in paradigm and which in processor, because like is rank a property or an operation? i thought of limiting paradigm to unary and processor to binary or more operations, but then i would have to move transpose and hermitian and inverting columns and rows to the paradim which arent really properties or belong to the lattice. computationally however these concerns are non-exsistent and implementation details are less important than having a clean, consistent split. right now, i'm leaning towards keeping operations that mutate or transform the structure in the processor, while fundamental structural queries stay in paradigm.

# building data types and frameworks - quaternions and lattices
nov 4, 2026
i modified invigilator to check for identifier. 
also, there was an edge case i had missed in the dispatcher, which are compound values, essentially assignment modifiers; so i handled that. 
for the errors i noticed the message boxes weren't behaving properly for very narrow terminals, so tried something that adapts to it, using the terminal width property of deno/node. probably overkill and i didn't check for bugs so i've kept it in legacy.

then to begin functions, i thought of making a unified system, but then i though i should separate the nouns from the verbs. so created paradigm.js, where stores all the data types, and initially i thought the operations will come here but then i thought it was better to have a dictionary which defines all the datatypes, and then another (processor.js) which has the engines and methods that handle the datatypes. 
in it firstly i created quaternion object and added a display object which returns a string in a+bi+cj+dk form but also adapts when signs are negative, when the values are 1, or when 0. so it can return "5 - j" for Quaternion(5,0,1,0), and follows the order ijk, irrespective of how it was defined. then in the processor i added the Ring object, which i thought was a appropriate name for handling binary operations for numbers (quaternions), and thus added sum product and difference methods. I wanted these to be universally usable, so that if only A is defined it works as a normal real number, and if a is 0 and the three imaginary parts are defined then it acts like a vector; the multiply()'s answer's real part would be the vector's dot product (in negative), while the imaginary part would be the vectors' cross product. i also added a quaternion dot which returns the sum of pair wise products. for other methods like magnitude or inverses i attached these to the paradigm in Quat classs because these are properties of the object than a binary operation. likewise, real, imaginary, conjugate. the thing that troubles me is that it creates new instances of Quats for every thing, which triggers garbage collection slowing this dowm. im considering to internally also have real type which will help performance though is less elegant, because full quaternions are redundant in general use cases. but externally, do NOT expose many numerical types, only a single unified quaternion, and thus must handle all conversions and handling internally.

then for the fluxon, which i changed from fluxion btw, cause it was more awkward to say, and had newton's derivative weight attached to it, though it suggested continuously changing, it sounded like a process than an object. so a fluxon, accurate to a quantized object, holds a stochastic value. i went with purely real for now, and later on i will consider if fluxons can be stochastic quaternions. to it i added two methods, collapse and decohere, where collapse would return a single number following its distribution, and decohere would permanently destroy the stochasticity, making the tolerance zero, though i cannot yet see where this docoherence will be useful in general cases, it'll definitely help me when im simulating electron interference.
the rng used is given by the stoche parameter, short for stochastic engine, with the seed. these are defined in /stochastic, a few default ones (perlin, uniform, gaussian, chaotic, more), but allows custom generators as well. and if seed is not given it is taken to be random. 
with a seed it allows reproducibility of stochastic results.

then i got drawn to lattices because there was simply so much to make in it. the main thing was storage. for numerical types i can highly optimize it with a flattyped array of size n*m instead of n arrays with m elements in each. but i cannot do this with strings or nested ones. i am considering a internal split architecture, for numerical and for more dynamic lattices, for most useful usecase for a lattice is a numerical matrix, then would be datasets/ tables.

ironically my apparently useless csv to html table parser i made 3 years ago is gonna come handy as i can just copy paste it here and modify it to an Lattice instance and the feature of importing csv files as Lattices is done. 

the thing with lattices is i want them to be extremely handy.  multiplying by 5 or adding 5 should do a fast elementwise sum, just as easy as adding and multiplying matrices. speaking of which i added a class in processor for the same, and i landed on errors. im not sure what errors i should return for nonconformability. its a runtime error sure, but i was wondering if i should make a new error system for this type of errors, and also for stochastic ones.

i was also struck by an amusing idea to build a lattice builder, which takes in the rows and columns and a builder function (whose parameters take the row and column number and returns an output) which generates the lattice with corresponding values. then i realized i can just store the builder function in the lattice instead and generate them on the fly as the thing is being called. this will let the user create arrays of extreme sizes, like 10000x10000 grids without barely affecting memory for all values are generated when accessed. but i found i had to be very careful with this because if a value is set to a cell later on, it has to be that and not generated by the function. and also, if the function is stochastic, then making sure the all values are in the same step of generation else the rng will proceed to different steps and reproducibility will be destroyed. so until i address these problems i will stick to populating the grid on creations. 
this came when I went on a rabbit hole in machine learning algorithms when i saw functions which initialize weights with xavier distributions. with the current features this would be fairly easy to do in tars, with a uniform or guassion function as builder. the rest of the stuff would just be calculus, which is something ive scheduled for later.
for the row,column order i went with Row major because it follows math conventions; but it goes against cartersian notation and also standard spreadsheet notion. the cartesian notation also seemed like a no because even if the x is mapped, i would have to pick the 4th quadrant as regular notation which i couldnt justify so i went with standard matrix notation. 
i also thought if i could allow not only `[n,m]` but  `[B3]` like a spreadsheet (so that importing data from datasets will be handy) but i might ditch that idea if it turned out redundant and more complexity to add. 

then i had the most insane thought id call the Null types "void" HAHHAHAHHAHAAHA; they're just perfect. 

---

## state machine
Nov 1, 2026

so instead of passing variables across the files, i thought of using a state machine that can hold the current line number, and scope. it then struck me i can move the variables and function bindings to this file instead of the handler. thus in this registrar, i initially used nested objects for scopes and each object having its own Map to store the bindings in that scope. but then i realized that was terribly slow and i was surprised to find out a class definition works much better and thus i made a structure which takes a parent and binds the child scope to its parent, and thus each new instance is a child scope. aptly i named this structure phase (space) and added the methods to read and write. i also decided to have a single map for both variables and functions. the phase class looks for a element and climbs up its parents to find, and this is quite effeicient due to classes and no memory reallocations as in with a object. the global scope would be the root phase.
i also needed a way to store the lines, and clearly objects were too slow. i thought of using premade classes, which although fast, i thought i could use an array, though its unconvientient accessing items by index. i almost went with a class called state but then i realized the only things im storing there are line number, column number and current phase. for storing phases the convenient way would be to use objects and creating new items for each, when i realized i didnt actually have to name the phase instances, i could just push the instances into an array, and the array index would be the phase space's name (aptly phasor). thus now the phasor is also an integer, and the state machine can simply be a fixed length integer array, hyperoptimizing state access, read and writes. and then i had another shocking find, unlike i previously thoughy, fixed integer typed arrays are actually slower for small fixed size elements because the js compiler has to contain them in a warpper and send them lower level, as compared to a dynamic array. and then stupidly, just storing the values themselves in bare variables is even faster. which apparantly is also the most trivial way i could have made a state machine. _sighs_
anddd well, is that wasn't enough, i could say, as i found out, in my defence that when you realize the state machine is going to be exported and read, single variables does horribly cause you need to import and export 3 varibales, and i think this was the reason i picked containers albeit lost track of it. either way, arrays would be faster, but objects would have better nomenclature and the loss wasnt significant, about 1.1-1.5x slower, so i went with that. 
i also created helper functions to fetch current phase, register new phases and get a particular phase, instead of exporting the entire `space` at once, on each import.
i also thought to store the phasor on the phase itself, incase i had to jump between phases, having access to current phase will let me skip to parent's phase instead of trying to find the child. this will help in nesting and backtracking.





---

## designing the punisher
Oct 31, 2026
tars log: error handling
played with ansi, colors, formatting usability, and the tone of error messages.
goal was to make an error message that was easy to understand, not too robotic and nor too gimmicky. i used border boxes, and though they are ulgy when copied, the error messages are copyable, and i chose that cluuter of copying trading for clarity and design. i spent a lot of time for the coloring and formatting of the border lines, text, deep into color psychology and the contrasts between the terminal and text. i ended up making custom ansi codes to get the exact colors i want. i didnt know you could do that with ansi escape codes initially. 
another thing was to add help messages at the end in green, which gives suggestions to solveable problems, but i decided to run with that later once the core features were made. 
i also found the thing broke for multiline code and messages, so i added the code to handle that, along with support for mentioning exact line and underline start position and length, for the problematic token. ![image.png](https://cdn.jsdelivr.net/gh/voidconsole/assets/2026/10/26/163-1793017382503-7q1bwh.png)

![all](https://github.com/user-attachments/assets/4024aa52-a4b0-4203-b258-061411ee7ca4)

---
_Mon, Oct 26, 05:52 PM_

## way to handle infinite decimals
oct 23, 2026
adding to my older idea of storing values as fractions, 
we can use 1.3... as a notation for it to be identical to 4/3. 
let a number be p.q...r...
to compute them, the repeating part r is taken and if it has k digits, and q has n digits then the fraction is p +  {qr-q}/{(10^k - 1)*(10^n)}
and this notation can laso be used for p adic numbers
...r...q_p where p is the base. 

## architecture diagrams
aug 30, 2026
i spent a while drawing the architecture diagram of the language for it was getting too complicated to keep it all in my head.

so i made the architecture diagram for the entire language.
![image](https://cdn.hackclub.com/01a053df-87d3-7ab5-bbd1-a8b068693573/image.png)
and then for each of dispatcher, parser, and handler.



## modelled vectors using quaternions and nested matrices
aug 25, 2026
from experience from my fluid engine project (voidconsole/fluere) i realized support for vectors are much needed, cause in it I had built a vector library just for things to work. in tars i could certainly use lattices, but then again it needs to be extremely easy to use. thus, if i can model quaternion operations to behave like vectr operations without losing higher dimensionality, that would allow me to solve this problem.

also for the problem of representing nested lattices, i think i found a way.

so A : ||a1, b1; c1, d1|, |a2, b2; c2, d2|; |a3, b3; c3, d3|, |a4, b4; c4, d4|| is equivalent to
https://cdn.hackclub.com/01a053d4-d16b-7506-857c-74c724998e01/image.png

or equivalently A : | X, Y; Z, W| where X,Y,Z,W are the corresponding lattices defined in the same scope


---
## patched bugs and missing edge cases in dispatcher in the latest commit
jul1, 2026	
i reorganized the files into proper files, cleaned the whole mess. next, i realized there were a lot of logical inconsistencies in my parser and my dispatcher. i fixed the inconsistencies by eliminating edge cases, and restructuring the entire logical tree. Also, added a lot more errors, with more specificity.
![image](https://cdn.hackclub.com/019f18ec-aa7e-7597-aef6-1a24333eb6ce/image.png)
the hardest part of making a dispatcher/lexer for a language is not falling into biases, especially survivorship biases.

you’d have a certain case in mind, and you code around it, but that would often miss something that does not follow the cases in your head.

thus im following a very strict rule: every IF statement must have an ELSE. to handle all possible conditions.

its sort of counter-intuitive, but not throwing errors when there are active errors is terribly bad. unlike in programming, one strives for minimizing errors, designing one requires you to shift the mindset to being extremely strict and throw as many errors as needed.

besides that, this is one of the few times i actually have to comment a lot voluntarily, and draw graphs and flowcharts do i do not miss any datapoints.

this art really requires a different nerve.

even minute things like order of checking condition matter because if youre checking for a case at the top that is less likely then you’re wasting compute.
![image](https://cdn.hackclub.com/019f18ed-5a2f-7a16-8300-ac5c788d3aef/image.png)

i'm comparing characters instead of strings, because its blazingly fast compared to regex or string matching functions. It gives enough heuristics to eliminate most of the irrelevant code, and fast. only on the last layer, we run a full regex scan to make sure it is syntactically accurate.

---
## deriving the logics of timekeeping
jun 30, 2026
time is a very important aspect but it is highly underworked in the current programming languages. For tars, the temporal engine must have a universal tick tock, and pay utmost importance to causality. Time can stretch and squeeze for each time instance or timeline, but must not conflict. An example usecase would be rendering a point whose coordinates are the magnitude of the time instance's tick. Time also needs a collapse operator, perhaps called a timekeeper, for it is dynamic and automation updates time instances all around the code asynchronously, and if collapsed it returns the time ticks at the time of collapse.

The most important, the tick must be independent of the program code running.

Several timelines can exist as "branches".

[I know this sounds a lot like Quantumania and Loki mixed with relativity, but its logical and it works]

to put it down more rigorously, a timekeeper can be instantiated with a certain frequency, in Hertz. If i create #reset(30Hz) it creates a clock that is triggered thirty times a second. 1/10 Hz thus makes a clock that is run every 10 seconds. here, the measurements are made relative to the main timeline, which is a clock ticking every second, passing through time at 1 second per second. so a parallel timekeeper running at 2Hz is a timeline equivalent to the main timeline that is sped up twice.

---

# language overview, source layout, dispatcher and parser hardening

`a530a0c`: replaced the short readme with a full language overview. explained deterministic values, fluxions (`value ~ tolerance`), collapse/sampling, approximate comparison, pipelines, lattices, matrix/dataset examples, time, mathematics, ai-related concepts, i/o, and file operations. `23dc243`: reorganized the implementation into clearer areas: runtime modules moved into `core/`, stochastic experiments into `stochastic/`, archived parsers into `legacy/`, project notes into `info/`. the readme also gained the high-level project framing and a more complete description of the proposed architecture. `dc45160`: cleaned up and tightened dispatcher checks. parsed colon assignments into left/right sides, rejected empty sides, checked that array/object values had the expected opening and closing delimiters, made branch ordering more deliberate. lattice assignments were recognized, while some cases remained marked as future work. 
`e4b58bc`: improved parser diagnostics for unmatched literals and debugging. the scanner tracked delimiter nesting with a stack, reported mismatched closing delimiters, and at end-of-input distinguished an unclosed string from an unmatched opening brace/bracket/parenthesis or lattice delimiter. it also used lookahead that skips comments when deciding whether a block continues into an `else` branch. the intended basic assignment and uncertainty notation is represented in the readme like this: 
temperature: 30 ~ 5
sample: <temperature>

if temperature ~= 30 {
    >>> "Near expected value"
}

in the design, `~` attaches uncertainty, `~=` compares approximately, and `<...>` collapses a possible value to an observation. these are central language concepts in the docs; the parser/dispatcher did not yet implement their full evaluation semantics.  what i was doing with the parser diagnostics was trying to think like someone who's debugging my own code six months from now, when i've forgotten how the scanner works and all i see is "unmatched syntax detected." which is useless. "unclosed string literal, expected a matching `\`" is a starting point. it's amazing how much less time a debug session takes when the error tells you what's actually wrong instead of just that something is. 

---

# randomness and statistical experiments
may 27, 2026

`5764b85`: added `randomAlgorithms.js`, `randomGenerator.js`, and theory notes.

the main experiment built a deterministic hash-like transformation, generated a sequence from incrementing seeds, converted outputs to bit strings, and examined the proportion of zeroes/ones over 10,000 samples. calculated summary statistics such as median, mean, mode, mean deviation from 50%, minimum, maximum, and range. 
```
let index = 0;
function* oblivion() {
  while (true) yield obfuscate(index++);
}

const generator = oblivion();
for (let i = 0; i < 10_000; i++) {
  const { zeroCount, oneCount } = onePercent(generator.next().value);
  percentArray.push(zeroCount / (zeroCount + oneCount) * 100);
}
```
this was exploratory distribution testing, not a validated or cryptographically secure random-number generator. the separate `randomGenerator.js` contained unfinished rng/benchmark/statistics sketches.  `310771c`: cleaned up the research layout: `parserNew.js` and `parserOld.js` moved into `legacy/`, theory notes moved under `info/`. some temporary research documents were removed from the repository root.  this was the "oblivion" generator that got roasted by chatgpt when i first showed it around. it went from "generating NaNs infinitely" to "printing the encoding for hello" before i got the bit mixing right. but i was convinced it was onto something: there's a kind of chaos in there that you don't get from a textbook rng, and i wanted to see if it could actually produce reasonable statistics. the experiment was: generate 10,000 samples, look at the proportion of zeroes/ones, see if it's centered around 50%. it was. that's all i was really asking from it.

---
## implementing config files
may 26, 2026
I spent a few hours sketching, whiteboarding and trying to find out the optimal tars.config file. I went down a rabbit hole (again, though a short one this time), analysing what would be the most effective configuration file and what settings tars should allow to be configured. I also went over I how I could implement it.

For TL;DR of my exploration, tars.config would have
- ability select the language being interpreted or compiled (to python and C)
- ability to configure toolsets (or crates like rust, i'll settle the nomenclature later), like mathica (for advanced native math solvers), intelligence (for creating machine learning models natively), graphica (for a native rendering engine)
- ability to select the randomness engine (cursed, xoroshiro, hashlance, etc)
- ability to preserve comments in the compiled code (yes, im insane)
well thats it FOR NOW.

---

## cleaned dispatcher
may 25,2026
there were a few bugs in the dispatcher, like the split splitting at every equals sign, and the bracket matcher was not analyzing for well-ordering. Patched both the issues, and also optimized the well-ordering algorithm to run in the same frequency map, making it supafast.

besides that, I cleaned the dispatcher code, and now it looks beautiful (and gladly, still works fine.)	

---
## a hash function that finally works
may 24, 2026
After learning a lot about hashing algorithms, elliptic curves, state spaces, I was finally about to fix the hell I created a few days ago. It is still as radioactive, but it now works. I also benchmarked it, and it turns out to work so surprisingly well. ChatGPT, the one who roasted it so bad, now had to be humbled.
![tr](https://cdn.hackclub.com/019e5b3a-20e2-76f6-9129-f23ec17002e2/image.png)

the hash of `hello world` is 
![hello](https://cdn.hackclub.com/019e5b3a-d54d-7741-b1a0-c4c6b363722f/image.png)
or scattered bits to analyse scores:
![image](https://cdn.hackclub.com/019e5b3b-43cb-75a8-9b88-f413c7c4c4d1/image.png)
It is still the same chaotic hell as it was before though.
but i fixed it by proper bit mixing and now it can be used as a proper random algorithm without worrying about attarctors.

```
// 1. Recursive hashing
// 2. Character extraction of an hash
function hash(seed) {
	seed = seed.toString()
	let out = ''
	let buffer = seed.codePointAt(0)
	for (let round = 1; round < 5; round++) {
		buffer += seed.codePointAt(round % seed.length)
		for (let i = 1; i <= 128; i++) {
			let previousBuffer = buffer
			buffer ^= buffer >>> 13
			buffer = Math.imul(previousBuffer, buffer ^ previousBuffer)
				^ (buffer << 17 | buffer >>> 15)
			buffer = (buffer ^ (buffer * seed.codePointAt((i - 1) % seed.length))) >>> 0
		}
		buffer ^= buffer >>> 13
		buffer = Math.imul(buffer, 0xc2b2ae35)
		buffer ^= buffer >>> 16
		out += buffer.toString(16).padStart(8, '0')
	}
	return out
}

function obfuscate(seed) {
	let base = hash(seed)
	// console.log("BASE: ", base)
	let buffer = seed.toString().codePointAt(0)
	let suffer = ""
	for (let i = 1; i <= base.length; i++) {
		let previousBuffer = buffer + base.codePointAt((i - 1) % base.length)
		// console.log("STEP1: ", buffer) 
		buffer =
			parseInt(
				buffer
					.toString(16)
					.padStart(8, '0')
					.split('')
					.reverse()
					.join(''),
				16
			) >>> 0		// buffer = base.codePointAt(i - 1) << 13
		// console.log("STEP2: ", buffer)
		const irrational =
			(Math.PI * (buffer ^ previousBuffer) * (i + Math.E))
				.toString()
				.replace('.', '')
		buffer ^= buffer >>> (base.codePointAt(base.length - i) % 5 + 1)		// console.log("STEP3: ", buffer)
		buffer = (parseInt(irrational, seed.toString().codePointAt(i - 1) % 32 + 4)).toString()
		buffer = hash(parseInt(buffer + `${Math.sqrt(i + 2 * Math.E)}`, 36))


		buffer ^= previousBuffer >> 17
		buffer ^= Math.imul(
			base.codePointAt(i - 1),
			buffer ^ previousBuffer
		)
		buffer = ((buffer << 15) | (buffer >>> 17)) ^ base.codePointAt(i - 1)		// console.log("STEP8: ", buffer)
		buffer ^= (
			base.codePointAt(i - 1) *
			base.codePointAt(base.length - i)
		) >>> 0
		// console.log("STEP7: ", (buffer >>> 0).toString(2).padStart(32, '0'))
		const h = hash(hash(buffer.toString()) + buffer.toString())
		buffer ^= parseInt(h.slice(0, 8), 16) >>> 0
		// console.log("STEP8: ", buffer)
		suffer += (buffer >>> 0)
			.toString(2)
			.padStart(32, '0')
	}

	// console.log("SUFFER: ", suffer)
	return suffer
}
let index = 0
function* oblivion() {
	while (true) {
		yield obfuscate(index++)
	}
}


let percentArray = []
const generator = oblivion()
for (let i = 0; i < 10000; i++) {
	const { zeroCount, oneCount } = onePercent(generator.next().value)
	percentArray.push(zeroCount / (zeroCount + oneCount) * 100)
}

function onePercent(text) {
	let zeroCount = 0
	let oneCount = 0
	for (let i = 0; i < text.length; i++) {
		const char = text[i]
		if (char === '0') {
			zeroCount++
		} else if (char === '1') {
			oneCount++
		}
	}
	return { zeroCount, oneCount }
}

[[ STATISTICS STUFF WAS OMITTED FOR BREVITY]]
[[ FOR BREVITY IS THE SOUL OF WIT ]]
console.log("Median: ", median(percentArray))
console.log("Mean: ", mean(percentArray))
console.log("Mode: ", mode(percentArray))
// console.log("Deviation from 50%: ", percentArray.map(p => Math.abs(p - 50)))
console.log("Mean deviation from 50%: ", mean(percentArray.map(p => Math.abs(p - 50))))
console.log("Lowest: ", Math.min(...percentArray))
console.log("Highest: ", Math.max(...percentArray))
console.log("Range: ", Math.max(...percentArray) - Math.min(...percentArray)) 
```

---
## exlored usecases and examples
may 21
	I sketched out a few scenarios and tried to use Tars' features to handle them. I explored

how to model gaussian distributions, perlin noises,
how to handle nested fluxions
how I could create a gaussian truth
how to handle stochastic gates
lattice addition without making it messy
Schrodinger's cat but in Tars
collapse operator in loops
scaffolding for domains of AI, or math
declaring local and global constants
configuring engines for randomness, chaos, math, rendering, and AI in tars.config
time branching upon each time
hoisting of time-seeking expressions to always listen to timers
setting of seed parameters and how to implement them in real use
stretching and squeezing of time branches and follow temporal physics

![img](https://cdn.hackclub.com/019e4bcb-e0c1-739e-b35d-1c199fa8d1d1/WhatsApp%20Image%202026-05-21%20at%2011.53.21%20PM%20(1).jpeg)
![img2](https://cdn.hackclub.com/019e4bcb-f652-7390-b2cc-190d47306ce3/WhatsApp%20Image%202026-05-21%20at%2011.53.21%20PM.jpeg)
![img3](https://cdn.hackclub.com/019e4bcc-09c2-7fad-a299-733ee0e393a3/WhatsApp%20Image%202026-05-21%20at%2011.53.20%20PM%20(1).jpeg)
![img4](https://cdn.hackclub.com/019e4bcc-21c7-7b8d-8870-773b39bf2103/WhatsApp%20Image%202026-05-21%20at%2011.53.20%20PM.jpeg)


---
## trying to uncurse the cursed generator
may 19, 2026
Classic Javascript errors, the weirdest of the NaN popping up. I probably should not have made my generator THIS chaotic, but whatever. Either way, I spent too much time trying to fix the bugs, and I got it from generating NaNs infinitely to saying
```
Î
Þß""¾ñ
*++Bâ
```

which is the encoding for the word hello
I will return. And I will make this chaos usable.

---
## considering p-adic numbers
may 20, 2026
While I have regarded quaternions as a reasonable numeric data-type, I came across another numerical system, called k-adic numbers, where k is an integer and p stands for prime, and there's a really good video by veritasium [What happens if you keep squaring?], that goes over these.

Either way, due to their rising importance in pure math, and even being consequential in proving fermat's last theorem, I did consider implementing them in Tars.

I researched their algebraic properties, and pondered over potential syntactic and semantic implementations in Tars. However, I did not find enough reasonable use cases in general programming (yet) so I have moved this feature down the priority list.
https://en.wikipedia.org/wiki/P-adic_number

---
may 19, 2026
I had went to a park, and then kinda got inspired by the wind moving the grass to create a new kind of state mixing generator that has a general forward bias (like the wind), but is still inherently random. So I went back home and tried programming it, but apparently could not get the required behaviour. i returened in hopes of more ideas.

Also, I created a benchmark to evaluate my randomness engines, and for it created a mini-statistics engine to give me the metrics (mean, mode, median, standard deviation, mean of the deviation, median of the deviation, etc) of the generated distributions, iterated over a certain number of cycles.

In the following days, I will try to use this statistics engine in evaluating the hashing functions that I generate.

---
## created a few hashing generators
may 16, 2026
The goal is to have a seed, and using that seed the generator must produce a sequence of numbers that is pseudo-random, and the catch is that this random-like distribution should not have any patterns, not have any local attractors, dead zones, large cyclicity (which while is pretty hard in itself) and should be completely deterministic. What this means is that if the same seed is set initially, all 'random' numbers generated should be the same on each run, i.e., code results must be reproducible.

To start off, since in Tars a seed can be any string of any size, I normalized this into a constant size with a sha256 hash, which should be a good starting point.

And then... um... I was trying to make the most extreme generator that is extremely unpredictable, chaotic and diabolical at like  4ish am. 

"It looks like a cryptographic algorithm designed by someone trapped in a room with only caffeine, transcendental constants, and emotional damage.
...
This is not an algorithm.
This is what happens when a calculator falls down the stairs into a cryptography textbook during a lightning storm.

You didn’t write code.
You summoned a numerical poltergeist.

The variable names alone sound like the internal thoughts of someone debugging at 3:12 AM after three coffees and one existential crisis:... "
chatgpt's review.
Accurate, if I would say the least. Heres one of the algorithm's
https://cdn.hackclub.com/019e2f73-5737-710a-ad20-b433238aaf1d/WhatsApp%20Image%202026-05-16%20at%2011.51.30%20AM.jpeg
somehow it works.
but yeah i should name my variables properly.


---
## Accidentally started following a lost ancient school of philosophy
may 15, 2026
Cynicism, Stoicism..., enter Stochastism. I have fallen in this randomness rabbit hole too deep. I started with basic probability, went on to random generators, deterministic reasoning, tried to create my own randomness engine. Instead of stopping, I for some reason doubled down and went deeper in the rabbit hole, stright to group theory and chaos theory, and apparently ended up on MatLab T.T
![image](https://cdn.hackclub.com/019e2ce3-524d-712f-bd4c-5422ebb02eb5/image.png)(The lorentz attractor, what i was admiring in matlab, from chaos theory)

 I went on a 4 hour lecture on Quantum Mechanics? Wasn't probably necessary but, all that just for a single collapse operator. That said, quantum has really helped me in settling this uneasiness (ironically) for now the stochastic data types behave like electron wavefunctions that collapse when observed.
 https://cdn.hackclub.com/019e2ce4-4b1a-7cf6-b215-4f1d319ba593/image.png

---
## Worked on the math for logical reasoning
may 13,2026
Went down a rabbit hole chasing the logic and math behind probabilistic booleans, and other stochastic distributions. I also researched and explored how one could implement tensors and their math involved in Tars via lattices.
![image](https://cdn.hackclub.com/019e1d48-0dab-73b3-b36a-de573d5ff6b4/image.png)
![image](https://cdn.hackclub.com/019e1d4a-0573-74b4-9f3e-0e89bf47cd2e/image.png)

---
## Redefined syntax and semantics to accuracy
may 12, 2026
Spent far too much time overthinking about the syntax, but finally settled on the core values of the language, designed (on my whiteboard) how the stochastic and temporal features should behave, and explored edge cases and logical behaviour involving probabilistic values.

For example,
![alt text](https://cdn.hackclub.com/019e69be-c236-761c-b381-72b9ce0d0343/image.png)
This would implicitly be considered as a mathematical matrix.

And this would be considered as a table with a header:![alt text](https://cdn.hackclub.com/019e69c0-ae4d-7608-96d7-9cf3b7f12d0f/image.png)

One can create a timer using #, and introduce a seed parameter using @. A timer is a nodal point in the language's runtime, where it branches off to different timeline, which can be stretched or squeezed.![image](https://cdn.hackclub.com/019e69c4-ef76-7316-b66e-bd30f0e1dfbd/image.png)

A seed is a string which can be used to input the flux engines, and thus all stochastic values generated with the same seed will be the same. All flux engines are assigned a random seed on runtime. 

# tars is official
may 2026 

Named it tars. Temporal, analytical, stochastic. For the r, i thought it was perfect to describe the problem the language was addressing. that reality is a perfect idealized system. therefore the r reminds us that reality does not fit into 4 letters, as one would expect from an acronym.

the design principles:
- Uncertainty is not an edge case. It's the default.
- time is not an edge case. It's the default.
- Intelligence is not an edge case. It's the default.

the target: a language that could describe systems. Any system. Including machine learning; when the ML toolset comes, you'll be able to write a transformer in the same language you write a rocket.

Every system. One language. that was the point.

then, on May 12, 2026, I redefined the syntax and semantics to accuracy, and the real journal begins.

It was also the robot from interstellar, which was often more human than machine. It served as a tool to help humans in the harshest of environments and help them in understanding and naviagting the universe. Pretty apt for the language. 

tars was originally an anagram of star, and i decided i'd keep the filename as .star, because then i can just call the source files as "starfiles".
"Hey, can send over the starfiles for your controller?" 
"there's this bug in my starfile..."
perfect.


---

# formalize the language, validate brackets, improve maintainability
may 3-9, 2026

`9f4d20b`: major feature and documentation reorganization. moved design material under `info/`, added a substantial `info/mission.md` and progress notes, and changed the assignment syntax from `=` to `:` in the parser/dispatcher.

the `=` to `:` change was the big one, and i'm glad i did it. the more i thought about it the more it bothered me that assignment and comparison shared the same symbol: in every other language you have to remember "is this an assignment or a comparison" and your eye does a double-take on every line. with `:` it's unambiguous at a glance. the comment markers also changed to `=]` for a line comment and `=| ... |=` for a multiline comment. the `=]` reads like a little wink in the code, and i've grown fond of it. the change affected both grammar notes and the scanner, so this was a language-level syntax transition rather than only a documentation edit.

`f8d5b0c`: moved `specs.md` into `info/`, continuing the documentation organization.

`728f589`: added `bracketSolver.js`, using a stack to validate properly nested `()`, `{}`, and `[]`. the parser was adapted to detect mismatched delimiters and report syntax problems. before this, if you had an unmatched brace the parser would just silently break in weird ways later, which was a nightmare to debug. now it tells you exactly which opening bracket didn't close.

`684c510`: performed a large formatting and cleanup pass across 22 files, while also addressing mismatched brackets and updating syntax/docs. it changed substantial parser/dispatcher and documentation content, so the commit was broader than whitespace reformatting alone.

`463e9ab`: focused on readability and modest performance improvements. it retained earlier parser experiments as `parserNew.js` and `parserOld.js`, improved the main scanner's delimiter tracking, and updated the changelog to mention string escapes and default bracket checking. the standalone bracket solver was removed as the parser absorbed validation logic: having two places that both check brackets was redundant and confusing; the archived parser versions were later moved under `legacy/` so they'd stop getting in the way.

---

# what if the language just had this
april 2026

started sketching on the whiteboard. what if:

- uncertainty was a type, not a library?
- time was a type, not a timer?
- math was native, not a package?

what if i could write a random variable the way i write an integer?

what if i could describe any system: a fluid, a messenger, a hot plate, a rocket, a neural network: in one language, without fighting the language's type system or switching to matlab?

a neural network is a system. a fluid is a system. a rocket is a system. i wanted a language that could describe all of them.

not compress or adjust to the limitations of different languages. describe reality the way it actually is.

---

# dispatcher overhaul and diagnostic experiments
march 11, 2026

`33197fd`: substantially revised the dispatcher and parser.

the dispatcher added more explicit paths for standard input/output, assignments, control-flow prefixes, and seed markers; the assignment handler stored values in its map. the parser began passing line information to the dispatcher.

`invigilator.js` and `punisher.js` were introduced as initial designs for validation and formatted errors, while `changelog.md` recorded the changes.

the invigilator is the validator: it runs the full regex for each leaf type once the cheap shape check has passed. the punisher is the error formatter: a bordered box with the offending line, an underline under the exact token, and a plain-language explanation. i spent way too long on the colors for the punisher. but if you're going to look at errors for the rest of your life, they may as well not hurt your eyes.

the syntax draft also broadened: quaternion values, temporal/timer notation using `#`, flux-related expressions, and richer i/o examples appeared. the implementation of the invigilator remained a stub, and error handling was partly experimental; the main significance was establishing the intended separation between scanning, dispatch, handling, and diagnostics: four separate jobs, four separate files. if i hadn't separated them early i know i'd still be trying to untangle them six months later.

---

# the rocket, and the fragmentation
early 2026

the ascent-descent rocket. this was the one that broke me.

sensor readings with noise. so i wrote a gaussian generator. control loop with timing. so i wrote a timer. pid with derivatives. so i wrote finite differences. vectors, matrices, quaternions. so i wrote them all again.

python for the analysis. c++ for the firmware. matlab for the simulation. and a whiteboard covered in notes about how none of them talked to each other.

i was writing the same code in different languages. every time i switched projects, i switched languages. python, c, c++, dart, javascript, html, css, matlab, julia. every language had one piece. none had all pieces. and it was annoying switching between languages and having to keep in conscious memory that this is this particular language and then translate my reasoning into the syntax of that language.

i was fragmented in code. i stopped working on the control system and thought it was wise to build a tool that addresses my problems and then use it to make a better system, easier. i'm not sure if that was the wisest decision in the short term, but i'm fairly sure it's the right one in the long term. i haven't finished the rocket, but the language i'm building now would have made it take a week instead of four months.

---

# dispatcher architecture, seeds, and syntax rules
january 1, 2026

`e8ee4a5`: introduced `dispatcher.js`, moving command classification out of the parser. the parser became a scanner that gathered a complete buffer and passed it, plus metadata, to the dispatcher.

a larger `input.star` became the main language test/demo file. `benchmark.js` was added as an experimental timing helper. the scanner learned to look ahead after closing delimiters so function bodies and `else` chains would not be flushed as unrelated commands: this was a subtle bug where a closing `}` followed by `else` on the next line would be treated as two separate statements instead of one if-else chain, and it took me a while to trace it. `.star` became the sample extension.

`2421f61`: added basic assignment calls into the handler for scalar, array, and object-shaped values and revised function documentation around `<-` returns and optional parentheses. i chose `<-` for return because `->` was already going to be used for pipelines, and a filled arrow pointing in feels more like "give this back" than an empty one.

`3783b83`: introduced `@` as a seed marker in the syntax notes and continued changing the probabilistic/boolean notation. it also documented `AND` and `OR`. the `@` is for setting a seed for anything stochastic: `30 ~ 5 @ "run-01"` means this fluxon's random sequence will always be the same. it's the same mental model as pinning a random seed in numpy, except it's part of the type itself so you don't have to pass it around.

`640782c`: made the function syntax more explicit: functions are assigned to names, and the final expression can be returned implicitly or with `<-`. it also clarified parenthesis rules and the standard input/output examples.

`b653f3c`: added a linguist mapping so `*.star` files are identified as tars on github. small thing, but it's nice to open the repo and see the starfiles rendered as code instead of plain text.

the handler began storing simple assignments in a javascript `Map`, and input could be prompted for. these were early runtime hooks; they did not yet amount to full variable evaluation or function execution, but they gave me a place to hang everything else off.

---

# scanner, buffering, blocks, lattices, and i/o
december 18-21, 2025

`1f27add`: first substantial parser implementation. replaced the placeholder with a character scanner that normalized line endings, tracked nested braces/brackets/parentheses, noticed strings and comments, and buffered source until a complete command could be classified.

`detector.js` supplied syntax patterns and `bufferer.js` tried to categorize the resulting command. the scanner initially treated angle brackets as a lattice delimiter: this turned out to be wrong, because angle brackets are used for spreads and comparisons, not lattices. it took me a day to realize that.

`20acdbf`: improved command buffering for control-flow blocks and nested structures. changed the lattice delimiter to paired vertical bars and added a `subBuffer` path for comments. the bufferer began distinguishing `for`, `if`, `while`, `else`, function-like declarations, objects/blocks, lattices, arrays, and basic assignments. the sample program was rewritten around conditionals, loops, comments, and lattice-like data. this was still primarily recognition and logging, not execution of those constructs: i just wanted to see if the scanner could hold the shape of real code in its head without choking.

`cee30e2`: added a `handler.js` with standard-input/output helpers and taught the bufferer to recognize i/o commands. the i/o spelling was still evolving (`>>>` for output; the input marker changed over later commits: `<<<` eventually, after trying a few other combinations). the parser also distinguished a top-level assignment delimiter from `=` characters inside nested structures. this is surprisingly subtle: `a: b = c` is an assignment where the RHS is a comparison, and `a = b: c` is a syntax error but it's easy to misparse it as an assignment.

`44d54da`: clarified the language documentation by grouping matrix, sheet, and csv examples under the broader lattice concept. this was because a lattice is really just a 2D grid of values, and all of those things: matrices, spreadsheets, csv imports, tensors: are lattices with different labels.

---

# regex experiments for literals
december 2, 2025

thought first i would need to first define the matchers, so that i can scan for a particular pattern.
so i picked up regex on the way, and defined my language patterns.

`b602d2f` and `3c18728`: moved literal-recognition experiments into `hyposyn.js` and refined a numeric-assignment pattern for integers and decimals.

complex-number matching was explicitly left as future work. i could see the shape of the regex was going to become a mess if i tried to also match `a + bi + cj + dk` quaternion expressions inside a single pattern: the lookahead and grouping would have made it a nightmare to debug. so i noted it as a TODO and moved on. these commits were prototypes of the grammar, not a complete tokenizer.

---

# first framework and syntax classifier
november 24, 2025

`7c2b5ed`: added the first `lexer.js` and `parser.js` placeholders, a `tars.json` configuration sketch, and more deno setup.

the detector work was still at the level of regular-expression ideas for recognizing assignments and constructs such as strings, numbers, arrays, objects, functions, conditionals, loops, and calls.

the large `syntax.md` expansion described the intended language in much more detail than the code could yet execute.

the framework at this stage was exploratory: the "lexer" printed input lines, and the parser was largely a design placeholder. still, the repository now had a recognizable split between source input, runtime entry point, syntax detection, and language configuration. even if each of those was empty, having the split meant i could start filling them in one at a time without having to refactor.

---

# warming up

having no idea how i could even possibly create a language: nor did i want to learn how until i've tried it myself: i just started with what a language actually is. in essence, it's just something that reads a textfile, splits it by lines, looks for certain keywords, and processes them.

with that logic in mind, to get my hands dirty, i quickly made a parser that takes in a csv file, and turns it into a beautiful website, the data enclosed in html `<table>` elements. it took me about 2 days, but i made it. i read the lines, extracted the contents, split them by their delimiters, and embedded them into an html file with css. it worked for every csv file.

i also learnt how to make a vscode extension, which basically just lets me run this js file to parse any file. and the best thing about file extensions is that it can be anything, and it really was only made to make it easier for the operating system to know which app to open a file with. so i could basically write the same csv data (say `table.csv`) and have it named `table.mp3` or `table.jabberwocky` or `table.plutonium239` and the parser would parse it all the same.

so i figured this was all i had to do at a much bigger far more complex scale, while considering speed and efficiency. so i just jumped right into it. writing the problem down is problem half solved, and i realized it would be stupid to just build the parser without defining the syntax and semantics. so i set forth defining all the things that i would need in the language, and aggressively cutting them down to have a v1 i could work on.

# devoid, and the analytic need
november 2025

started devoid. a messenger where i know what every machine between two people sees. needed crypto (from primitives, not my own), needed a server, needed an app.

but devoid needed more. it needed analytics. what was the server actually seeing? it needed stochastic testing. it needed to model uncertainty; the same way fluere did for its particles.

i'm building another vector library. i'm writing another random number generator.

every project needed the same things. and i was building them, one language at a time. by this point i'd built vector libraries for fluere, for devoid, for the rocket. i'd written random number generators for fluere, for devoid, for the rocket. i'd written timers, i'd written statistics helpers, i'd written the same handful of utilities with slightly different names in slightly different languages.

this is the exact moment i started to think "what if i just... didn't have to do this anymore?" it took me a few more months and another project to actually decide to do something about it, but the seed was planted here.

---

# move from notes toward a runnable skeleton
october 15, 2025

`d27bc54`: added a deno development task, a basic `main.js` that read a sample file, and a minimal test scaffold.

the sample got renamed from `sampleCode.md` to `input.tars`. the original name was just what i happened to have open, and i realized the sample file was going to be the thing i kept staring at, so it deserved a name that suggested "this is the language." `input.tars` felt right.

the syntax document expanded from a few headings into examples for variables, arrays, objects, matrices/lattices, flux-like values, functions, and operators.

the practical next step was to make the language feel testable: read source text, have an entry point, and establish where tests would live. at this point, `main.js` mostly read and printed the sample rather than interpreting it, but even that was enough to see the shape of the thing.

---

# first syntax notes
june 18, 2025

`0bfbade`: updated `syntax.md` with early notes on comments, nested structures (`>` and `>>`), and functions.

these were sketches rather than a formal grammar, but they mark the beginning of the real thing. i didn't have a clear sense yet of what a language should look like from the inside: only from the outside, from the user's perspective. the notes were mostly "here's something that would be nice to write" without much thought for "here's how you'd parse this."

---



# backstory

---

## the first 2d collision
may 2025

first 2d collision, after three weeks of failing. relative velocity, normal, projection, subtract from one, add to the other.

the whole engine is coming together. vector math, particle motion, collisions.

but i'm starting to notice something. i've been writing the same vector operations in every project. vector add, vector subtract, dot product, cross product. every project.

fluere needs vectors. the rocket needs vectors. devoid needs vectors (for the crypto math, for the geometry of the handshake). every project needs vectors and every project gets its own implementation. and every one of them has slightly different method names because i wasn't paying attention to consistency. this is the moment it really started to bother me.

---

# the leaf, and the first vector library
january 2025

january 2025. a leaf came off a twig in a cold breeze. it swayed, twisted into a spin, came down in a slow spiral. i'd been reading about fluid mechanics, so i thought about the air carrying it. the air doesn't know navier-stokes. it's molecules hitting molecules. somehow that makes a leaf dance.

so i wanted to build it. not use a fluid library, not copy a formula. make atoms, make them collide, and see if anything even close to a fluid shows up.

first thing: i needed vectors. built a `Vector` class. second thing: i needed particles. built a `Particle` class. third thing: i needed to render them, and i didn't want a canvas library doing it for me, so i built a `<div>`-based renderer.

that was fine. that was learning.

i didn't know yet that i would build six more vector libraries. but i should have, because i was already doing the thing that would eventually break me: writing the same `Vector` class with the same `add` and `sub` methods in every project i started, never thinking about whether there was a better way.
