// prox.ts
export const fork: unique symbol = Symbol.for("prox:fork") as never;
export const Fork: typeof fork = fork;
export const $fork: typeof fork = fork;

export const proxied: unique symbol = Symbol.for("prox:proxied") as never;
export const Proxied: typeof proxied = proxied;
export const $proxied: typeof proxied = proxied;

export const target: unique symbol = Symbol.for("prox:target") as never;
export const Target: typeof target = target;
export const $target: typeof target = target;

// plugin/write-fs.ts
export const localPath: unique symbol = Symbol.for("prox:fs:localPath") as never;
export const LocalPath: typeof localPath = localPath;
export const $localPath: typeof localPath = localPath;

export const manager: unique symbol = Symbol.for("prox:fs:manager") as never;
export const Manager: typeof manager = manager;
export const $manager: typeof manager = manager;

export const pathFor: unique symbol = Symbol.for("prox:pathFor") as never;
export const PathFor: typeof pathFor = pathFor;
export const $pathFor: typeof pathFor = pathFor;

export const serializeOptions: unique symbol = Symbol.for("prox:serializeOptions") as never;
export const SerializeOptions: typeof serializeOptions = serializeOptions;
export const $serializeOptions: typeof serializeOptions = serializeOptions;

// plugin/aggro.ts
export const aggro: unique symbol = Symbol.for("prox:aggro") as never;
export const Aggro: typeof aggro = aggro;
export const $aggro: typeof aggro = aggro;

export const parent: unique symbol = Symbol.for("prox:aggro:parent") as never;
export const Parent: typeof parent = parent;
export const $parent: typeof parent = parent;
