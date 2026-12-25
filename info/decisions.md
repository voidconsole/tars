Decisions I had to take which were not deductively logical but something I had to choose to best define the language. 

- chose : for assignment to prevent common misconception that '=' means equals
  and not one-sided assignment to a memory location in programming.
- set <> as a sampling operator instead of random() as a function call because
  of native stochasticity
- lattices start at index 0,0, where first element is the row, and the second is the columns. so its like X, Y.
- a lattice slice includes the start index but not the end index
- weight of a kleen p returns a distribution [0,p), half-open interval
- when two stochastic variables are added, and if their stochastic engines are different, then order of precedence is (until convolutions replace them):
  if only one of them has a seed/stoche, that is picked.
  if both of them have a seed/stoche, the one on the left precedes over the one on the right.
- order of operations is left to right, and not right to left, and decided not to make separate rules for quaternions and matrices over multiplication