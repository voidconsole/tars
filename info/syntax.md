# tars language reference

> **t**emporal, **a**nalytical and **s**tochastic.
> The **r** reminds us that reality doesn't fit neatly into four letters.

This document describes the complete language: what you write and what it does. It is the target design, so not everything here runs yet.

**◇** marks syntax or behaviour that is proposed to fill a gap and is not yet a settled design decision.

Source files end in `.star`.

## Contents

1. [Basics](#1-basics)
2. [Variables and scope](#2-variables-and-scope)
3. [Types](#3-types)
4. [Operators](#4-operators)
5. [Numbers and strings](#5-numbers-and-strings)
6. [Arrays and objects](#6-arrays-and-objects)
7. [Quaternions](#7-quaternions)
8. [Kleens](#8-kleens)
9. [Fluxons](#9-fluxons)
10. [Collapse and sampling](#10-collapse-and-sampling)
11. [Stoches](#11-stoches)
12. [Seeds](#12-seeds)
13. [Lattices](#13-lattices)
14. [Control flow](#14-control-flow)
15. [Functions](#15-functions)
16. [Pipelines](#16-pipelines)
17. [Time](#17-time)
18. [Input, output and files](#18-input-output-and-files)
19. [Modules](#19-modules)
20. [Errors](#20-errors)
21. [Mathematics](#21-mathematics)
22. [Artificial intelligence](#22-artificial-intelligence)
23. [Graphics and web](#23-graphics-and-web)
24. [Configuration](#24-configuration)
25. [Examples](#25-examples)

---

## 1. Basics

```
name: "Mr. Fantastic Fox"
temperature: 30 ~ 5

if temperature > 32 {
    >>> "warm"
}
```

- One statement per line. No semicolons are needed.
- A statement continues onto the next line while a `( )`, `[ ]`, `{ }`, `| |` or backtick string is open, or when the next line starts with `->`.
- Names are case-sensitive.

### Comments

```
=] a comment to the end of the line

=|
a comment over
several lines
|=
```

### Names

A name starts with a letter or `_`, followed by any of those or digits. `$` is reserved for [seeds](#12-seeds).

Reserved words: `if`,`else`,`for`,`in`,`while`,`break`,`continue`,`try`,`catch`,`finally`,`const`,`void`,`true`,`false`,`maybe`,`AND`,`OR`,`XOR`,`NOT`,`import`,`export`,`as`

---

## 2. Variables and scope

`:` assigns. `=` only ever compares.

```
age: 18
age: age + 1
age = 19          =] a question, not an assignment
```

### Compound assignment

| Form | Same as |
|---|---|
| `x+: v` | `x: x + v` |
| `x-: v` | `x: x - v` |
| `x*: v` | `x: x * v` |
| `x/: v` | `x: x / v` |
| `x%: v` | `x: x % v` |
| `x^: v` | `x: x ^ v` |

### Constants ◇

```
PI: const 3.14159
```

Reassigning a constant is an error.

### Scope

Each block `{ }` opens a new **phase space**. A block can read names from the spaces around it.

`:` on a name that already exists in an outer space updates it. ◇ 
Otherwise it creates the name in the current space. Function parameters and loop variables are always new and local.

```
total: 0
for i in 0..5 {
    step: i * 2       =] exists only inside the loop
    total+: step      =] updates the outer total
}
>>> total             =] 20
```

---

## 3. Types

| Type | Written as | Holds |
|---|---|---|
| Number | `42`, `3.14` | a real number |
| String | `"hello"` | text |
| Quaternion | `1 + 2i + 3j + 4k` | four components; also serves as complex number and 3D vector |
| Kleen | `true`, `maybe`, `maybe(0.9)` | the probability that something is true |
| Fluxon | `30 ~ 5` | an uncertain number |
| Array | `[1, 2, 3]` | an ordered list |
| Object | `{ x: 1 }` | named fields |
| Lattice | `\| 1, 2; 3, 4 \|` | a matrix, table or tensor |
| Function | `(x) { <- x }` | behaviour |
| Timekeeper | `#t(30)` | a live clock |
| SeedSequence | `SeedSequence("run")` | a supply of distinct seeds |
| Void | `void` | nothing |

There is no separate boolean type. `true` and `false` are Kleens.

---

## 4. Operators

Listed from tightest to loosest binding.

| Operators | Meaning | Order |
|---|---|---|
| `()` `[]` `.` | call, index, member | left to right |
| `~`  | build a fluxon | does not chain |
| `^` | power | **right to left** |
| `-x`  | negation | right to left |
| `*` `/` `%` | multiply, divide, remainder | left to right |
| `+` `-` | add, subtract | left to right |
| `=` `!=` `<` `<=` `>` `>=` `~=` | compare | left to right |
| `NOT` | logical not | right to left |
| `AND` | logical and | left to right |
| `XOR` | exclusive or | left to right |
| `OR` | logical or | left to right |
| `->` | pipeline | left to right |
| `:` and compound forms | assignment | loosest |

```
2 ^ 3 ^ 2          =] 512
30 ~ 5 + 2 ~ 1     =] (30 ~ 5) + (2 ~ 1), which is 32 ~ 6
30 ~ (2 + 3)       =] parentheses for a computed tolerance
```

Write spaces around `<` when a minus sign follows: `a < -1`. Without them, `<-` means return.

---

## 5. Numbers and strings

### Numbers

```
a: 42
b: 3.14
c: 1.5e-3
d: 1_000_000
e: 0xFF           =] hex
f: 0b1010         =] binary
g: 0o77           =] octal
```

Dividing by zero is a runtime error.

### Rational mode ◇

With `rational_compute` on, arithmetic on rationals is exact. A repeating decimal is written with `...` after the repeating part.

```
third: 0.3...          =] exactly 1/3
sixth: 0.1...6...      =] 0.1666…, exactly 1/6
x: 1.3...              =] exactly 4/3
```

### Strings

```
a: "double"
b: 'single'
c: `backticks may
span several lines`
```

Escapes: `\"` `\'` `` \` `` `\\`

`+` joins strings, and converts the other side to text if needed.

```
>>> "age: " + 18
```

| Method ◇ | Result |
|---|---|
| `.length` | number of characters |
| `.slice(start, end)` | part of the string, `end` excluded |
| `.split(sep)` | array of strings |
| `.trim()` | without surrounding space |
| `.upper()` `.lower()` | changed case |
| `.replace(a, b)` | with every `a` replaced by `b` |

---

## 6. Arrays and objects

### Arrays

```
nums: [1, 2, 3, 4]
nums[0]              =] 1
nums[1:3]            =] [2, 3]
nums[0]: 10
```

Indexes start at 0. Slices include the start and exclude the end.

Methods ◇: `.length`, `.push(v)`, `.pop()`, `.map(f)`, `.filter(f)`, `.reduce(f, start)`, `.sort(f)`, `.contains(v)`.

### Objects

```
person: {
    name: "Alice",
    age: 24
}

person.name           =] "Alice"
person["age"]         =] 24
person.age: 25
```

---

## 7. Quaternions

`a + bi + cj + dk`, where `i² = j² = k² = ijk = -1`. Write any subset of parts in any order.

```
z: 3 + 4i                  =] complex number
v: 2i + 3j + 4k            =] 3D vector
q: 1 + 2i + 3j + 4k
```

A digit is required before the unit (`1i`), so `i`, `j` and `k` remain ordinary names.

| Operation | Result |
|---|---|
| `p + q`, `p - q` | part by part |
| `p * q` | Hamilton product; order matters |
| `p / q` | `p * q.inverse()` |
| `q ^ n` | `n` must be an integer |
| `p.dot(q)` | sum of the pairwise products |

| Method | Result |
|---|---|
| `.magnitude()` | length |
| `.real()` | the real part |
| `.imaginary()` | the `i j k` parts |
| `.conjugate()` | signs of `i j k` flipped |
| `.inverse()` | conjugate divided by magnitude squared |

For vectors (real part 0), `u * v` has real part `-dot(u, v)` and imaginary part `cross(u, v)`.

Quaternions print in `a + bi + cj + dk` order, leaving out zero parts.

---

## 8. Kleens

A Kleen is a single weight from 0 to 1: the probability of being true. Named after Stephen Cole Kleene.

```
a: true            =] weight 1
b: false           =] weight 0
c: maybe           =] weight 0.5
d: maybe(0.9)      =] weight 0.9
```

### Logic

Operands are treated as independent. The result is a Kleen. Nothing is sampled.

| Expression | Weight of the result |
|---|---|
| `NOT p` | `1 - p` |
| `p AND q` | `p·q` |
| `p OR q` | `p + q - p·q` |
| `p XOR q` | `p + q - 2·p·q` |

Each operand counts as independent, even the same name twice: `a AND a` for `a: maybe` has weight 0.25.

### Comparing Kleens

`=` and `!=` compare weights and give `true` or `false`. So do `<` `<=` `>` `>=`. `p ~= q` gives a weight of `1 - |p - q|`.

Kleens have no arithmetic. `maybe + maybe` is a type error.

### Resolving

```
x: <d>             =] true or false; d is unchanged
d.decohere()       =] d itself becomes true or false for good
```

---

## 9. Fluxons

A fluxon is a number with uncertainty: a centre, a tolerance, a stoche (its distribution) and a seed.

```
t: 30 ~ 5                          =] from 25 up to 35, uniform
g: 30 ~ 5 @gaussian                =] with a distribution
s: 30 ~ 5 $"run-01"                =] with a seed
h: 30 ~ 5 @gaussian $"run-01"      =] both
```

Tolerance must be zero or positive.

### Arithmetic keeps uncertainty

Arithmetic on fluxons gives a new fluxon whose range covers every possible result. Plain numbers count as fluxons with zero tolerance.

```
a: 30 ~ 5
b: 2 ~ 1

a + b          =] 32 ~ 6
a - b          =] 28 ~ 6
a * 3          =] 90 ~ 15
a * b          =] the full range 25..105, written 65 ~ 40
a / b          =] from the four corner quotients
a ^ 2          =] integer powers
```

Dividing by a fluxon whose range contains zero is a runtime error.

Each operand is independent. `a - a` gives `0 ~ 10`, not 0. To use one value twice, sample it first:

```
v: <a>
v - v          =] 0
```

### Distribution of a result ◇

In the complete language, the result of an operation has the true combined distribution (by convolution and its relatives) over the new range.

Until then: if one side has a non-default stoche, it is used; if both do, the left one is used. Seeds follow the same rule.

### Comparisons give Kleens

A comparison returns the probability that it holds.

| Expression | Weight |
|---|---|
| `a < b`, `a > b`, `<=`, `>=` | probability that it is true for a sample of each |
| `a = b` | overlap of the two ranges ÷ their combined span |
| `a != b` | `1 -` the above |
| `a ~= b`, two fluxons | same as `=` |
| `a ~= n`, a fluxon and a number ◇ | `true` if `n` lies within the range, otherwise `false` |
| `a = n`, a fluxon and a number ◇ | `false` unless the tolerance is 0 and the values match |

```
t: 30 ~ 5
t > 32         =] maybe(0.3)
t ~= 30        =] true
```

`~=` between two plain numbers means `=`. ◇ The overlap rule assumes uniform ranges; other stoches use their own distributions. ◇

### Methods

| Method | Effect |
|---|---|
| `.collapse()` | one sample, same as `<x>` |
| `.decohere()` | samples once and sets the tolerance to 0 for good |
| `.value` `.tolerance` ◇ | read the parts |

---

## 10. Collapse and sampling

`< >` is the **collapse operator**. It collapses whatever is inside it into one concrete value, taken **now**. The source is left unchanged.

| Inside `< >` | Result |
|---|---|
| nothing | a number in [0, 1) |
| a fluxon | a number drawn from it |
| a Kleen | `true` or `false` |
| a clock | its tick count at this moment |
| an expression | the expression is evaluated, then collapsed |
| `weight: value` pairs | one of the values |
| a stoche | a number drawn from it |

```
<>                              =] a number in [0, 1)
<temperature>                   =] sample a fluxon
<flag>                          =] true or false
<t>                             =] sample a live clock
<30 ~ 5>                        =] build and sample at once
<0.1: "A", 0.4: "B", 0.5: "C">  =] weighted choice
<uniform([0, 10])>              =] sample a stoche over a range
<gaussian([0, 10], 5, 1)>       =] range, mean, standard deviation
```

- Every `< >` is a fresh collapse. `<x> - <x>` is usually not zero.
- A collapsed value never changes afterwards. `started: <t>` keeps the tick at which that line ran.
- Weights in a weighted choice are relative, so `<1: "A", 3: "B">` is valid. Weights and values may be any expression.
- Comparisons cannot be written inside `< >`. Assign first, then collapse.

### When collapse happens by itself

The test of an `if` or `while` is evaluated to a Kleen, and that Kleen is collapsed once.

```
x: 30 ~ 5
if x > 32 { ... }       =] runs about 30% of the time
if <x> > 32 { ... }     =] same odds, sample written out
```

Two separate conditions on `x` are independent, so both `x > 32` and `x < 28` can pass. To keep them consistent, collapse once:

```
v: <x>
if v > 32 { ... }
else if v < 28 { ... }
```

---

## 11. Stoches

A stoche is a distribution that turns random bits into values over a range `[lower, upper]`.

| Stoche | Range | Extra arguments (default) |
|---|---|---|
| `uniform` | lower included, upper excluded | none |
| `closedUniform` | both ends included | none |
| `gaussian` | truncated to the range | mean (centre), standard deviation (width ÷ 6) |
| `exponential` | truncated; bounds must not be negative | rate (1) |
| `poisson` | whole numbers in the range | lambda (required) |
| `perlin` ◇ | smooth noise | scale (1) |

Ranges are written `[lower, upper]`.

`poisson` has no default lambda, so give it one:

```
<poisson([0, 10], 4)>
```

### Attaching a stoche with `@`

`@` chooses the distribution of a fluxon. **It is only valid in a fluxon definition.**

```
a: 30 ~ 5 @gaussian               =] default arguments
b: 30 ~ 5 @gaussian(1, 2)         =] peak at 31, standard deviation 2
c: 30 ~ 5 @exponential(0.5)       =] rate
d: 30 ~ 5 @poisson(4)             =] lambda
```

The stoche samples an offset in `[-tolerance, +tolerance]`, which is added to the centre. Arguments are therefore relative to the centre. For stoches that need a non-negative range or whole numbers, the offset is measured from the lower end of the range. ◇

Inside `< >` a stoche is called by name, with its range written out, and takes no `@`.

### Your own stoche ◇

A stoche is a function of a range and a random source.

```
skewed: (range, rng) {
    u: rng.next()
    <- range[0] + u * u * (range[1] - range[0])
}

x: 30 ~ 5 @skewed
```

---

## 12. Seeds

A seed makes randomness repeatable. Write `$` directly before the seed, after the thing being defined.

```
a: 30 ~ 5 $314159265                 =] number
b: maybe(0.8) $"meow"         =] string
c: <> $maybe                   =] a literal used as the seed
d: 30 ~ 5 @gaussian $a_seed    =] the value held by the variable a_seed
```

`$name` reads the variable `name`; if it does not exist, that is a reference error. So `$hello` looks up a variable, while `$"hello"` is the text itself.

A seed may be a number, string, bigint (`42n`), `true`, `false`, `maybe` or `void`.

```
run: "experiment-7"
x: 0 ~ 1 $run
y: <uniform([0, 10])> $run
```

Seeds go where randomness is defined: fluxons, Kleens, `<>`, stoches, weighted choices and clock branches. `<x>` takes no seed, since `x` keeps its own.

**What a seed promises:** the same seed gives the same *sequence* on every run. It does not give the same value on every sample.

```
r: 0.5 ~ 0.5 $"exp-1"
p: <r>
q: <r>          =] differs from p, but both repeat on the next run
```

Two definitions with the same seed produce the same sequence. This includes a seeded definition inside a loop: it restarts every time round.

### SeedSequence

For many independent streams, draw seeds from a sequence.

```
seeds: SeedSequence("particles", 1000, 32)    =] master seed, capacity, bits

for i in 0..1000 {
    p: <> $seeds.next()
    >>> p
}
```

| Member | Effect |
|---|---|
| `.next()` | the next seed |
| `.at(n)` | seed number `n` |
| `.reset()` | start again |

Seeds from one sequence are all different, up to its capacity. Match the bit width to the engine: 32 for `mulberry32` and `mt19937`, 64 for the others. A mismatch loses the guarantee. Two different master seeds can, very rarely, collide.

### Engines

Set in [configuration](#24-configuration): `mulberry32` (default), `pcg32`, `mt19937`, `xoroshiro128**`, `oblivion`.

None of them is safe for passwords or secrets.

---

## 13. Lattices

A lattice is a grid: rows separated by `;`, items by `,`.

```
M: |
    1, 2, 3;
    4, 5, 6;
   |
```

A new line may also end a row. ◇

### Tables

A first row of names makes a table. ◇

```
students: |
    Name,  Physics, Math;
    Alice, 91,      95;
    Bob,   87,      90;
|

students.Physics        =] [91, 87]
students[1, 0]          =] "Alice"
students[2, 2]: 93      =] change Bob's Math mark
```

A first row made entirely of strings or bare words is read as a header. It counts as row 0 when indexing, and column access leaves it out.

### Indexing

Row first, then column, both from 0. Slices exclude the end.

```
M[0, 0]         =] 1
M[1, 2]         =] 6
M[0:2, 1:3]     =] rows 0 and 1, columns 1 and 2
M[1, 2]: 9
```

### Arithmetic

| Expression | Result |
|---|---|
| `A + B`, `A - B` | element by element; shapes must match |
| `A * B` | matrix product; `A.columns` must equal `B.rows` |
| `A * k`, `A / k`, `A + k`, `A - k` | applied to every element |

Arithmetic needs numeric lattices. Fluxon and quaternion elements are allowed and follow their own rules. ◇

### Members

| Member | Result |
|---|---|
| `.rows`, `.columns` | size |
| `.T`, `.transpose()` | transpose |
| `.det()`, `.trace()`, `.adjoint()`, `.inverse()` | square matrices |
| `.rank()`, `.rref()` | any numeric matrix |
| `.hermitian()` ◇ | conjugate transpose |
| `.kron(B)` ◇ | Kronecker (tensor) product |
| `.convolve(K, stride)` | convolution (kernel flipped), stride defaults to 1 |
| `.cut(row1, col1, row2, col2)`  | same as slicing |
| `.find(f)` | first match as `{ value, row, column }`, or `void` |
| `.count(f)` | number of matches |
| `.reverseRows()`, `.reverseColumns()` | flipped copy |

The test `f` receives `(value, row, column)`.

### Building

```
I: Lattice.build(3, 3, (i, j) {
    if i = j { <- 1 }
    <- 0
})
```

### Higher dimensions

Lattices nest. `||` opens a lattice of lattices; all inner blocks must have the same shape.

```
T: ||
    1, 2; 3, 4 |,    | 5, 6; 7, 8;
    9, 10; 11, 12 |, | 13, 14; 15, 16
   ||

T[0, 1]          =] | 5, 6; 7, 8 |
T[0, 1][1, 0]    =] 7
```

It can also be built from named lattices: `T: | X, Y; Z, W |`. There is no separate tensor type.

---

## 14. Control flow

### Conditions

```
if score > 90 {
    >>> "Excellent"
} else if score > 50 {
    >>> "Fine"
} else {
    >>> "Retry"
}
```

Parentheses around the condition are optional. The condition must be a Kleen; it is sampled once (see [§10](#10-collapse-and-sampling)).

### Loops

```
for i in 0..10 { ... }          =] 0 to 9
for item in inventory { ... }   =] each element
while count < 10 { count+: 1 }
```

`break` leaves a loop and `continue` skips to the next pass. ◇

A `while` condition is sampled again on every pass:

```
while maybe(0.9) { ... }        =] about 9 passes on average
```

### Pattern matching ◇

Not yet designed.

---

## 15. Functions

```
square: (x) { <- x * x }
add: (a, b) { <- a + b }

add(2, 3)            =] 5
```

`<-` returns a value and leaves the function. 

Functions are values: store them, pass them, return them. They remember the names around where they were defined.

```
apply: (f, v) { <- f(v) }
apply(square, 5)             =] 25

makeCounter: () {
    count: 0
    <- () {
        count+: 1
        <- count
    }
}

next: makeCounter()
next()                       =] 1
next()                       =] 2
```

### Defaults and rest ◇

```
greet: (name: "world") { <- "hello, " + name }
sum: (...nums) { <- nums.reduce(add, 0) }
```

Arguments are evaluated before the body runs.

---

## 16. Pipelines

`->` passes the value on the left as the **first argument** of the function on the right.

```
data -> clean -> normalize          =] normalize(clean(data))
data -> split(0.8)                  =] split(data, 0.8)   ◇

result: data
    -> clean
    -> normalize
```

---

## 17. Time

Time is a native value. Each clock runs on its own, independently of how fast your code runs.

### Creating a clock

`#` creates a clock. The number is its frequency in ticks per second (Hz).

```
#t(30)          =] 30 ticks per second
#slow(0.1)      =] one tick every 10 seconds

t.begin()       =] start counting from 0
t.pause()
t.resume()
t.terminate()   =] stop; the count is kept
```

A clock does not count until `begin()`. Time is measured in that clock's ticks, so on a 30 Hz clock, 90 ticks is 3 seconds.

### Live time and sampled time

The name of a clock is the **live clock**. `<t>` collapses it to the tick count at the moment that line runs.

```
current: <t>       =] a number; it never changes afterwards
```

In arithmetic outside a condition, use `<t>`. ◇

### Watchers

An `if` whose condition refers to a clock **directly** is a watcher. It is registered when reached, then checked on every tick of that clock, without blocking the program.

```
if t = 10  { >>> "once, at tick 10" }
if t > 10  { >>> "on every tick after 10" }
if t < 10  { >>> "on every tick before 10" }
```

With `<t>`, it is an ordinary `if`, checked once, at the time the line runs.

```
if <t> > 10 { >>> "already past tick 10 when we got here" }
```

A watcher may mix time with anything else. The whole condition is evaluated again on each tick, so uncertain parts are collapsed afresh.

```
if t > 0 AND temperature > 32 { >>> "warm at tick " + <t> }
```

Watchers take no `else`, run in the order written when several fire on one tick, and end when their clock is terminated. ◇ The program stays alive while a running clock has a watcher. ◇

### Branching timelines ◇

A branch is a new clock that starts from another's current time and runs at its own rate. It never changes the past of its parent.

```
fast: t.branch(120)
replay: t.branch(30) $"run-01"      =] randomness inside it repeats
```

### All clocks

```
freeze()       =] pause every clock
thaw()         =] resume them
```

### Scheduling and concurrency ◇

Watchers are the scheduling tool. General concurrency primitives are not yet designed.

---

## 18. Input, output and files

### Screen and keyboard

```
>>> "Hello World"
>>> x + 1

name: <<<
age: <<< "Enter your age"
```

`<<<` returns a string. Convert with `number(text)`. ◇

### Files

```
content: read("data.txt")
write("out.txt", content)        =] replaces the file
append("log.txt", "entry")
```

### Data files ◇

```
table: read.csv("students.csv")     =] a lattice with headers
config: read.json("settings.json")  =] an object or array
write.csv("out.csv", table)
write.json("out.json", config)
```

---

## 19. Modules

```
=] math.star
add: (a, b) { <- a + b }
export { add }
```

```
import "math.star" { add }
add(2, 3)

import "math.star" as math
math.add(2, 3)
```

Paths are relative to the importing file. The `.star` ending may be left off. ◇

Packages installed by name, and calling code written in other languages (FFI), are not yet designed.

---

## 20. Errors

tars reports errors in a box showing the line, the problem spot and a plain explanation.

| Kind | Example |
|---|---|
| `syntax` | an unclosed bracket |
| `type` | `maybe + 1` |
| `runtime` | dividing by zero, index out of bounds |
| `reference` | a name that was never defined |

```
try {
    risky()
} catch err {
    >>> err.type
    >>> err.message
} finally {
    cleanup()
}
```

`finally` is optional. `err` has `type`, `message`, `line`, `column` and `source`. ◇ Syntax errors are reported before the block runs and cannot be caught. ◇

Raising your own error ◇:

```
punish("value must be positive")
```

---

## 21. Mathematics

Basic functions are built in ◇: `sqrt abs exp ln log sin cos tan asin acos atan floor ceil round min max`, and the constants `pi` and `e`. They accept fluxons and return fluxons.

The `mathematica` toolset adds the following. All names here are ◇.

```
f: (x) { <- x ^ 2 }

df: derive(f)                     =] a new function
area: integrate(f, 0, 1)
root: solve((x) { <- x ^ 2 = 2 }, [0, 2])

=] dy/dt = -0.5y, starting at 10, for t from 0 to 5
path: ode((t, y) { <- -0.5 * y }, 10, [0, 5])

best: minimize(f, [-1, 1])
spectrum: fft(signal)
```

| Area | Functions |
|---|---|
| Statistics | `mean median mode variance std skew kurtosis correlate` |
| Linear algebra | lattice members ([§13](#13-lattices)), `eigen solve` |
| Calculus | `derive integrate ode gradient` |
| Signals | `fft ifft convolve` |

---

## 22. Artificial intelligence

The `intelletum` toolset. Member names beyond `train`, `predict` and `test` are ◇.

```
data: Dataset("data.csv")
train, held: data -> clean -> normalize -> split(0.8)    =] 

model: Classifier(train)
model.train()

>>> model.test(held)
prediction: model.predict(input)
```

Data: text, images, audio, video, time series, graphs, multimodal.

Tasks: classification, regression, generation, translation, summarization, detection, segmentation, clustering, retrieval, reinforcement learning, reasoning. How each task other than classification is written is not yet designed.

---

## 23. Graphics and web

The `graphica` (rendering) and `webs` (web and networking) toolsets are part of the plan. Their syntax is not yet designed.

---

## 24. Configuration

An optional `tars.json` in the project root. Comments are allowed.

```json
{
    "mode": "interpreter",
    "toolsets": ["fluxon", "mathematica"],
    "settings": {
        "ai_debug": false,
        "rational_compute": false,
        "preserve_comments": true,
        "stochastic_settings": {
            "engine": "mulberry32",
            "default_seed": false
        }
    }
}
```

| Key | Meaning |
|---|---|
| `mode` | `"interpreter"` or `"compiler"` |
| `target` ◇ | compiler output: `"javascript"`, `"python"`, `"rust"` or `"c"` |
| `toolsets` | any of `fluxon`, `mathematica`, `intelletum`, `graphica`, `webs` |
| `ai_debug` | extra diagnostics for AI work |
| `rational_compute` | exact fractions |
| `preserve_comments` | keep comments in compiled output |
| `engine` | random engine |
| `default_seed` | seed for anything not given one; `false` means different on every run |

The values shown are the defaults.

---

## 25. Examples

These use `sqrt`, `.kron` and `.hermitian`, which are marked ◇ above.

### 25.1 Deciding under uncertainty

Combine noisy sensors and beliefs without writing any probability code.

```
distance: 3 ~ 1.5            =] metres to the obstacle
battery: 25 ~ 10             =] percent

clear: distance > 2          =] maybe(0.833...)
tired: battery < 20          =] maybe(0.25)

go: clear AND NOT tired      =] maybe(0.625)
>>> go

if go {
    >>> "moving"             =] happens 62.5% of the time
} else {
    >>> "holding position"
}
```

### 25.2 Measurement error that carries itself

Gravity from a pendulum, with the uncertainty worked out for you.

```
length: 1 ~ 0.01             =] metres
period: 2.006 ~ 0.01         =] seconds

g: 4 * pi ^ 2 * length / period ^ 2
>>> g                        =] about 9.81 ~ 0.20
```

### 25.3 Monte Carlo, repeatable

```
x: 0.5 ~ 0.5 $"pi-x"
y: 0.5 ~ 0.5 $"pi-y"

inside: 0
for i in 0..100000 {
    if <x> ^ 2 + <y> ^ 2 < 1 { inside+: 1 }
}

>>> 4 * inside / 100000      =] close to 3.14, the same on every run
```

### 25.4 Live monitoring

A clock, a sensor and a watcher, with no event loop.

```
#clock(10)
core: 70 ~ 8 @gaussian $"reactor"
alarms: 0

clock.begin()

if clock > 0 AND core > 75 {
    alarms+: 1
    >>> "hot at tick " + <clock>
}

if clock = 100 {
    >>> "alarms in 10 seconds: " + alarms
    clock.terminate()
}
```

### 25.5 Radioactive decay

Every atom has a 5% chance to decay on each tick.

```
#c(20)
atoms: 1000
c.begin()

if c > 0 {
    for i in 0..atoms {
        if maybe(0.05) { atoms-: 1 }
    }
}

if c = 14 {
    >>> atoms                =] roughly half are left
    c.terminate()
}
```

### 25.6 Two timelines

```
#earth(1)
#ship(100)                   =] a timeline running 100 times faster

earth.begin()
ship.begin()

if earth = 5 {
    >>> <ship>               =] about 500
    ship.terminate()
    earth.terminate()
}
```

### 25.7 Quantum operators

Pauli matrices are lattices, and complex numbers are just quaternions.

```
X: | 0, 1;    1, 0   |
Y: | 0, -1i;  1i, 0  |
Z: | 1, 0;    0, -1  |

>>> X * Y - Y * X            =] the commutator: 2i times Z

H: | 1, 1; 1, -1 | / sqrt(2)     =] Hadamard gate
S: | 1, 0; 0, 1i |               =] phase gate
zero: | 1; 0 |

plus: H * zero
>>> (plus.hermitian() * X * plus)[0, 0]     =] expectation of X: 1
```

### 25.8 Interference and measurement

```
psi: H * S * H * zero

p0: psi[0, 0].magnitude() ^ 2        =] 0.5
p1: psi[1, 0].magnitude() ^ 2        =] 0.5

>>> <p0: "0", p1: "1">               =] measure it
```

### 25.9 Entanglement

```
I: | 1, 0; 0, 1 |
CNOT: |
    1, 0, 0, 0;
    0, 1, 0, 0;
    0, 0, 0, 1;
    0, 0, 1, 0
|

bell: CNOT * H.kron(I) * | 1; 0; 0; 0 |

p00: bell[0, 0].magnitude() ^ 2
p11: bell[3, 0].magnitude() ^ 2

for shot in 0..10 {
    >>> <p00: "00", p11: "11">       =] the two qubits always agree
}
```

### 25.10 Edge detection

```
image: |
    0, 0, 9, 9;
    0, 0, 9, 9;
    0, 0, 9, 9;
    0, 0, 9, 9
|

laplacian: |
    0,  1, 0;
    1, -4, 1;
    0,  1, 0
|

>>> image.convolve(laplacian)        =] | 9, -9; 9, -9 |
```

### 25.11 Rotating a vector in 3D

```
angle: pi / 2                        =] 90 degrees about the z axis
q: cos(angle / 2) + sin(angle / 2) * 1k

v: 1i
>>> q * v * q.conjugate()            =] j, up to rounding
```

### 25.12 Weather as a Markov chain

```
seeds: SeedSequence("weather", 14, 32)
today: "sunny"

for day in 0..14 {
    if today = "sunny" {
        today: <0.8: "sunny", 0.2: "rainy"> $seeds.next()
    } else {
        today: <0.4: "sunny", 0.6: "rainy"> $seeds.next()
    }
    >>> today
}
```