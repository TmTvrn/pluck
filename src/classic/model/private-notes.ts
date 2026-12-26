// The model is public. What one module alone needs to remember about a piece of it stays out of the model, in notes.

/** Notes a module keeps about each of some objects, begun the first time they are asked for and forgotten with the object. */
export function privateNotes<Subject extends object, Notes>(
  begin: (subject: Subject) => Notes,
): (subject: Subject) => Notes {
  const kept = new WeakMap<Subject, Notes>();
  return (subject) => {
    let notes = kept.get(subject);
    if (notes === undefined) {
      notes = begin(subject);
      kept.set(subject, notes);
    }
    return notes;
  };
}

/** Something worked out from a whole list (a lookup, a selection), kept until the list is replaced or changes length. */
export function listIndex<Item, Index>(
  build: (list: readonly Item[]) => Index,
): (list: readonly Item[]) => Index {
  const entryFor = privateNotes((list: readonly Item[]) => ({ length: list.length, index: build(list) }));
  return (list) => {
    const entry = entryFor(list);
    if (entry.length !== list.length) {
      entry.length = list.length;
      entry.index = build(list);
    }
    return entry.index;
  };
}
