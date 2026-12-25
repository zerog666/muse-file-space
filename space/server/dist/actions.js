// @bun
// ../node_modules/zod/v4/core/core.js
var _a;
function $constructor(name, initializer, params) {
  function init(inst, def) {
    if (!inst._zod) {
      Object.defineProperty(inst, "_zod", {
        value: {
          def,
          constr: _,
          traits: new Set
        },
        enumerable: false
      });
    }
    if (inst._zod.traits.has(name)) {
      return;
    }
    inst._zod.traits.add(name);
    initializer(inst, def);
    const proto = _.prototype;
    const keys = Object.keys(proto);
    for (let i = 0;i < keys.length; i++) {
      const k = keys[i];
      if (!(k in inst)) {
        inst[k] = proto[k].bind(inst);
      }
    }
  }
  const Parent = params?.Parent ?? Object;

  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    var _a;
    const inst = params?.Parent ? new Definition : this;
    init(inst, def);
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    for (const fn of inst._zod.deferred) {
      fn();
    }
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
var $brand = Symbol("zod_brand");

class $ZodAsyncError extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
}

class $ZodEncodeError extends Error {
  constructor(name) {
    super(`Encountered unidirectional transform during encode: ${name}`);
    this.name = "ZodEncodeError";
  }
}
(_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
var globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}
// ../node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
function cached(getter) {
  const set = false;
  return {
    get value() {
      if (!set) {
        const value = getter();
        Object.defineProperty(this, "value", { value });
        return value;
      }
      throw new Error("cached value already set");
    }
  };
}
function nullish(input) {
  return input === null || input === undefined;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
  const ratio = val / step;
  const roundedRatio = Math.round(ratio);
  const tolerance = Number.EPSILON * Math.max(Math.abs(ratio), 1);
  if (Math.abs(ratio - roundedRatio) < tolerance)
    return 0;
  return ratio - roundedRatio;
}
var EVALUATING = /* @__PURE__ */ Symbol("evaluating");
function defineLazy(object, key, getter) {
  let value = undefined;
  Object.defineProperty(object, key, {
    get() {
      if (value === EVALUATING) {
        return;
      }
      if (value === undefined) {
        value = EVALUATING;
        value = getter();
      }
      return value;
    },
    set(v) {
      Object.defineProperty(object, key, {
        value: v
      });
    },
    configurable: true
  });
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
function mergeDefs(...defs) {
  const mergedDescriptors = {};
  for (const def of defs) {
    const descriptors = Object.getOwnPropertyDescriptors(def);
    Object.assign(mergedDescriptors, descriptors);
  }
  return Object.defineProperties({}, mergedDescriptors);
}
function esc(str) {
  return JSON.stringify(str);
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
var allowsEval = /* @__PURE__ */ cached(() => {
  if (globalConfig.jitless) {
    return false;
  }
  if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
    return false;
  }
  try {
    const F = Function;
    new F("");
    return true;
  } catch (_) {
    return false;
  }
});
function isPlainObject(o) {
  if (isObject(o) === false)
    return false;
  const ctor = o.constructor;
  if (ctor === undefined)
    return true;
  if (typeof ctor !== "function")
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
function shallowClone(o) {
  if (isPlainObject(o))
    return { ...o };
  if (Array.isArray(o))
    return [...o];
  if (o instanceof Map)
    return new Map(o);
  if (o instanceof Set)
    return new Set(o);
  return o;
}
var propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== undefined) {
    if (params?.error !== undefined)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin === "optional" && shape[k]._zod.optout === "optional";
  });
}
var NUMBER_FORMAT_RANGES = {
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-340282346638528860000000000000000000000, 340282346638528860000000000000000000000],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
};
function pick(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".pick() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = {};
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        newShape[key] = currDef.shape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
function omit(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".omit() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = { ...schema._zod.def.shape };
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        delete newShape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
function extend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const checks = schema._zod.def.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    const existingShape = schema._zod.def.shape;
    for (const key in shape) {
      if (Object.getOwnPropertyDescriptor(existingShape, key) !== undefined) {
        throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
      }
    }
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
function safeExtend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to safeExtend: expected a plain object");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
function merge(a, b) {
  if (a._zod.def.checks?.length) {
    throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
  }
  const def = mergeDefs(a._zod.def, {
    get shape() {
      const _shape = { ...a._zod.def.shape, ...b._zod.def.shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    get catchall() {
      return b._zod.def.catchall;
    },
    checks: b._zod.def.checks ?? []
  });
  return clone(a, def);
}
function partial(Class, schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".partial() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in oldShape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = Class ? new Class({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      } else {
        for (const key in oldShape) {
          shape[key] = Class ? new Class({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    },
    checks: []
  });
  return clone(schema, def);
}
function required(Class, schema, mask) {
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in shape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = new Class({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      } else {
        for (const key in oldShape) {
          shape[key] = new Class({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    }
  });
  return clone(schema, def);
}
function aborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex;i < x.issues.length; i++) {
    if (x.issues[i]?.continue !== true) {
      return true;
    }
  }
  return false;
}
function explicitlyAborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex;i < x.issues.length; i++) {
    if (x.issues[i]?.continue === false) {
      return true;
    }
  }
  return false;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a;
    (_a = iss).path ?? (_a.path = []);
    iss.path.unshift(path);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function finalizeIssue(iss, ctx, config) {
  const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
  const { inst: _inst, continue: _continue, input: _input, ...rest } = iss;
  rest.path ?? (rest.path = []);
  rest.message = message;
  if (ctx?.reportInput) {
    rest.input = _input;
  }
  return rest;
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}

// ../node_modules/zod/v4/core/errors.js
var initializer = (inst, def) => {
  inst.name = "$ZodError";
  Object.defineProperty(inst, "_zod", {
    value: inst._zod,
    enumerable: false
  });
  Object.defineProperty(inst, "issues", {
    value: def,
    enumerable: false
  });
  inst.message = JSON.stringify(def, jsonStringifyReplacer, 2);
  Object.defineProperty(inst, "toString", {
    value: () => inst.message,
    enumerable: false
  });
};
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, { Parent: Error });
function flattenError(error, mapper = (issue) => issue.message) {
  const fieldErrors = {};
  const formErrors = [];
  for (const sub of error.issues) {
    if (sub.path.length > 0) {
      fieldErrors[sub.path[0]] = fieldErrors[sub.path[0]] || [];
      fieldErrors[sub.path[0]].push(mapper(sub));
    } else {
      formErrors.push(mapper(sub));
    }
  }
  return { formErrors, fieldErrors };
}
function formatError(error, mapper = (issue) => issue.message) {
  const fieldErrors = { _errors: [] };
  const processError = (error, path = []) => {
    for (const issue of error.issues) {
      if (issue.code === "invalid_union" && issue.errors.length) {
        issue.errors.map((issues) => processError({ issues }, [...path, ...issue.path]));
      } else if (issue.code === "invalid_key") {
        processError({ issues: issue.issues }, [...path, ...issue.path]);
      } else if (issue.code === "invalid_element") {
        processError({ issues: issue.issues }, [...path, ...issue.path]);
      } else {
        const fullpath = [...path, ...issue.path];
        if (fullpath.length === 0) {
          fieldErrors._errors.push(mapper(issue));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < fullpath.length) {
            const el = fullpath[i];
            const terminal = i === fullpath.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    }
  };
  processError(error);
  return fieldErrors;
}

// ../node_modules/zod/v4/core/parse.js
var _parse = (_Err) => (schema, value, _ctx, _params) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError;
  }
  if (result.issues.length) {
    const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, _params?.callee);
    throw e;
  }
  return result.value;
};
var _parseAsync = (_Err) => async (schema, value, _ctx, params) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  if (result.issues.length) {
    const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, params?.callee);
    throw e;
  }
  return result.value;
};
var _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError;
  }
  return result.issues.length ? {
    success: false,
    error: new (_Err ?? $ZodError)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? {
    success: false,
    error: new _Err(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);
var _encode = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _parse(_Err)(schema, value, ctx);
};
var _decode = (_Err) => (schema, value, _ctx) => {
  return _parse(_Err)(schema, value, _ctx);
};
var _encodeAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _parseAsync(_Err)(schema, value, ctx);
};
var _decodeAsync = (_Err) => async (schema, value, _ctx) => {
  return _parseAsync(_Err)(schema, value, _ctx);
};
var _safeEncode = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParse(_Err)(schema, value, ctx);
};
var _safeDecode = (_Err) => (schema, value, _ctx) => {
  return _safeParse(_Err)(schema, value, _ctx);
};
var _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParseAsync(_Err)(schema, value, ctx);
};
var _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
  return _safeParseAsync(_Err)(schema, value, _ctx);
};
// ../node_modules/zod/v4/core/regexes.js
var cuid = /^[cC][0-9a-z]{6,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{26}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
var uuid = (version) => {
  if (!version)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
var email = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
function emoji() {
  return new RegExp(_emoji, "u");
}
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^[A-Za-z0-9_-]*$/;
var httpProtocol = /^https?$/;
var e164 = /^\+[1-9]\d{6,14}$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
var date = /* @__PURE__ */ new RegExp(`^${dateSource}$`);
function timeSource(args) {
  const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
  const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
  return regex;
}
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
  const time = timeSource({ precision: args.precision });
  const opts = ["Z"];
  if (args.local)
    opts.push("");
  if (args.offset)
    opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
  const timeRegex = `${time}(?:${opts.join("|")})`;
  return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
var string = (params) => {
  const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
  return new RegExp(`^${regex}$`);
};
var integer = /^-?\d+$/;
var number = /^-?\d+(?:\.\d+)?$/;
var boolean = /^(?:true|false)$/i;
var _null = /^null$/i;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;

// ../node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a = inst._zod).onattach ?? (_a.onattach = []);
});
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
    if (def.value < curr) {
      if (def.inclusive)
        bag.maximum = def.value;
      else
        bag.exclusiveMaximum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
    if (def.value > curr) {
      if (def.inclusive)
        bag.minimum = def.value;
      else
        bag.exclusiveMinimum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst) => {
    var _a;
    (_a = inst._zod.bag).multipleOf ?? (_a.multipleOf = def.value);
  });
  inst._zod.check = (payload) => {
    if (typeof payload.value !== typeof def.value)
      throw new Error("Cannot mix number and bigint in multiple_of check.");
    const isMultiple = typeof payload.value === "bigint" ? payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0;
    if (isMultiple)
      return;
    payload.issues.push({
      origin: typeof payload.value,
      code: "not_multiple_of",
      divisor: def.value,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = def.format;
    bag.minimum = minimum;
    bag.maximum = maximum;
    if (isInt)
      bag.pattern = integer;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          continue: false,
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const curr = inst._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
    if (def.maximum < curr)
      inst._zod.bag.maximum = def.maximum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const curr = inst._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
    if (def.minimum > curr)
      inst._zod.bag.minimum = def.minimum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.minimum = def.length;
    bag.maximum = def.length;
    bag.length = def.length;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length === def.length)
      return;
    const origin = getLengthableOrigin(input);
    const tooBig = length > def.length;
    payload.issues.push({
      origin,
      ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
      inclusive: true,
      exact: true,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a, _b;
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = def.format;
    if (def.pattern) {
      bag.patterns ?? (bag.patterns = new Set);
      bag.patterns.add(def.pattern);
    }
  });
  if (def.pattern)
    (_a = inst._zod).check ?? (_a.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {});
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
  def.pattern ?? (def.pattern = lowercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
  def.pattern ?? (def.pattern = uppercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
  $ZodCheck.init(inst, def);
  const escapedRegex = escapeRegex(def.includes);
  const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position}}${escapedRegex}` : escapedRegex);
  def.pattern = pattern;
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.includes(def.includes, def.position))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "includes",
      includes: def.includes,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.endsWith(def.suffix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "ends_with",
      suffix: def.suffix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// ../node_modules/zod/v4/core/doc.js
class Doc {
  constructor(args = []) {
    this.content = [];
    this.indent = 0;
    if (this)
      this.args = args;
  }
  indented(fn) {
    this.indent += 1;
    fn(this);
    this.indent -= 1;
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" });
      arg(this, { execution: "async" });
      return;
    }
    const content = arg;
    const lines = content.split(`
`).filter((x) => x);
    const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
    const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (const line of dedented) {
      this.content.push(line);
    }
  }
  compile() {
    const F = Function;
    const args = this?.args;
    const content = this?.content ?? [``];
    const lines = [...content.map((x) => `  ${x}`)];
    return new F(...args, lines.join(`
`));
  }
}

// ../node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 4,
  patch: 3
};

// ../node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const checks = [...inst._zod.def.checks ?? []];
  if (inst._zod.traits.has("$ZodCheck")) {
    checks.unshift(inst);
  }
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks, ctx) => {
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks) {
        if (ch._zod.def.when) {
          if (explicitlyAborted(payload))
            continue;
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError;
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    const handleCanaryResult = (canary, payload, ctx) => {
      if (aborted(canary)) {
        canary.aborted = true;
        return canary;
      }
      const checkResult = runChecks(payload, checks, ctx);
      if (checkResult instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError;
        return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
      }
      return inst._zod.parse(checkResult, ctx);
    };
    inst._zod.run = (payload, ctx) => {
      if (ctx.skipChecks) {
        return inst._zod.parse(payload, ctx);
      }
      if (ctx.direction === "backward") {
        const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
        if (canary instanceof Promise) {
          return canary.then((canary) => {
            return handleCanaryResult(canary, payload, ctx);
          });
        }
        return handleCanaryResult(canary, payload, ctx);
      }
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError;
        return result.then((result) => runChecks(result, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
  defineLazy(inst, "~standard", () => ({
    validate: (value) => {
      try {
        const r = safeParse(inst, value);
        return r.success ? { value: r.data } : { issues: r.error?.issues };
      } catch (_) {
        return safeParseAsync(inst, value).then((r) => r.success ? { value: r.data } : { issues: r.error?.issues });
      }
    },
    vendor: "zod",
    version: 1
  }));
});
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string(inst._zod.bag);
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_) {}
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
  def.pattern ?? (def.pattern = guid);
  $ZodStringFormat.init(inst, def);
});
var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === undefined)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid(v));
  } else
    def.pattern ?? (def.pattern = uuid());
  $ZodStringFormat.init(inst, def);
});
var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
  def.pattern ?? (def.pattern = email);
  $ZodStringFormat.init(inst, def);
});
var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const trimmed = payload.value.trim();
      if (!def.normalize && def.protocol?.source === httpProtocol.source) {
        if (!/^https?:\/\//i.test(trimmed)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid URL format",
            input: payload.value,
            inst,
            continue: !def.abort
          });
          return;
        }
      }
      const url = new URL(trimmed);
      if (def.hostname) {
        def.hostname.lastIndex = 0;
        if (!def.hostname.test(url.hostname)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: def.hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.protocol) {
        def.protocol.lastIndex = 0;
        if (!def.protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.normalize) {
        payload.value = url.href;
      } else {
        payload.value = trimmed;
      }
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
  def.pattern ?? (def.pattern = emoji());
  $ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
  def.pattern ?? (def.pattern = nanoid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
  def.pattern ?? (def.pattern = cuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
  def.pattern ?? (def.pattern = cuid2);
  $ZodStringFormat.init(inst, def);
});
var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
  def.pattern ?? (def.pattern = ulid);
  $ZodStringFormat.init(inst, def);
});
var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
  def.pattern ?? (def.pattern = xid);
  $ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
  def.pattern ?? (def.pattern = ksuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
  def.pattern ?? (def.pattern = datetime(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
  def.pattern ?? (def.pattern = date);
  $ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
  def.pattern ?? (def.pattern = time(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
  def.pattern ?? (def.pattern = duration);
  $ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
  def.pattern ?? (def.pattern = ipv4);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv4`;
});
var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
  def.pattern ?? (def.pattern = ipv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv6`;
  inst._zod.check = (payload) => {
    try {
      new URL(`http://[${payload.value}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "ipv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv4);
  $ZodStringFormat.init(inst, def);
});
var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    const parts = payload.value.split("/");
    try {
      if (parts.length !== 2)
        throw new Error;
      const [address, prefix] = parts;
      if (!prefix)
        throw new Error;
      const prefixNum = Number(prefix);
      if (`${prefixNum}` !== prefix)
        throw new Error;
      if (prefixNum < 0 || prefixNum > 128)
        throw new Error;
      new URL(`http://[${address}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "cidrv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
function isValidBase64(data) {
  if (data === "")
    return true;
  if (/\s/.test(data))
    return false;
  if (data.length % 4 !== 0)
    return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}
var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
  def.pattern ?? (def.pattern = base64);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64";
  inst._zod.check = (payload) => {
    if (isValidBase64(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
function isValidBase64URL(data) {
  if (!base64url.test(data))
    return false;
  const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return isValidBase64(padded);
}
var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
  def.pattern ?? (def.pattern = base64url);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64url";
  inst._zod.check = (payload) => {
    if (isValidBase64URL(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64url",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
  def.pattern ?? (def.pattern = e164);
  $ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
  try {
    const tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return false;
    const [header] = tokensParts;
    if (!header)
      return false;
    const parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return false;
    if (!parsedHeader.alg)
      return false;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return false;
    return true;
  } catch {
    return false;
  }
}
var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidJWT(payload.value, def.alg))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "jwt",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = inst._zod.bag.pattern ?? number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {}
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? "Infinity" : undefined : undefined;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {}
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodNull = /* @__PURE__ */ $constructor("$ZodNull", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = _null;
  inst._zod.values = new Set([null]);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (input === null)
      return payload;
    payload.issues.push({
      expected: "null",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = Array(input.length);
    const proms = [];
    for (let i = 0;i < input.length; i++) {
      const item = input[i];
      const result = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result) => handleArrayResult(result, payload, i)));
      } else {
        handleArrayResult(result, payload, i);
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
function handlePropertyResult(result, final, key, input, isOptionalIn, isOptionalOut) {
  const isPresent = key in input;
  if (result.issues.length) {
    if (isOptionalIn && isOptionalOut && !isPresent) {
      return;
    }
    final.issues.push(...prefixIssues(key, result.issues));
  }
  if (!isPresent && !isOptionalIn) {
    if (!result.issues.length) {
      final.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: undefined,
        path: [key]
      });
    }
    return;
  }
  if (result.value === undefined) {
    if (isPresent) {
      final.value[key] = undefined;
    }
  } else {
    final.value[key] = result.value;
  }
}
function normalizeDef(def) {
  const keys = Object.keys(def.shape);
  for (const k of keys) {
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
      throw new Error(`Invalid element at key "${k}": expected a Zod schema`);
    }
  }
  const okeys = optionalKeys(def.shape);
  return {
    ...def,
    keys,
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
function handleCatchall(proms, input, payload, ctx, def, inst) {
  const unrecognized = [];
  const keySet = def.keySet;
  const _catchall = def.catchall._zod;
  const t = _catchall.def.type;
  const isOptionalIn = _catchall.optin === "optional";
  const isOptionalOut = _catchall.optout === "optional";
  for (const key in input) {
    if (key === "__proto__")
      continue;
    if (keySet.has(key))
      continue;
    if (t === "never") {
      unrecognized.push(key);
      continue;
    }
    const r = _catchall.run({ value: input[key], issues: [] }, ctx);
    if (r instanceof Promise) {
      proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut)));
    } else {
      handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut);
    }
  }
  if (unrecognized.length) {
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst
    });
  }
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => {
    return payload;
  });
}
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  if (!desc?.get) {
    const sh = def.shape;
    Object.defineProperty(def, "shape", {
      get: () => {
        const newSh = { ...sh };
        Object.defineProperty(def, "shape", {
          value: newSh
        });
        return newSh;
      }
    });
  }
  const _normalized = cached(() => normalizeDef(def));
  defineLazy(inst._zod, "propValues", () => {
    const shape = def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        propValues[key] ?? (propValues[key] = new Set);
        for (const v of field.values)
          propValues[key].add(v);
      }
    }
    return propValues;
  });
  const isObject2 = isObject;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = {};
    const proms = [];
    const shape = value.shape;
    for (const key of value.keys) {
      const el = shape[key];
      const isOptionalIn = el._zod.optin === "optional";
      const isOptionalOut = el._zod.optout === "optional";
      const r = el._zod.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut)));
      } else {
        handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut);
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    return handleCatchall(proms, input, payload, ctx, _normalized.value, inst);
  };
});
var $ZodObjectJIT = /* @__PURE__ */ $constructor("$ZodObjectJIT", (inst, def) => {
  $ZodObject.init(inst, def);
  const superParse = inst._zod.parse;
  const _normalized = cached(() => normalizeDef(def));
  const generateFastpass = (shape) => {
    const doc = new Doc(["shape", "payload", "ctx"]);
    const normalized = _normalized.value;
    const parseStr = (key) => {
      const k = esc(key);
      return `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
    };
    doc.write(`const input = payload.value;`);
    const ids = Object.create(null);
    let counter = 0;
    for (const key of normalized.keys) {
      ids[key] = `key_${counter++}`;
    }
    doc.write(`const newResult = {};`);
    for (const key of normalized.keys) {
      const id = ids[key];
      const k = esc(key);
      const schema = shape[key];
      const isOptionalIn = schema?._zod?.optin === "optional";
      const isOptionalOut = schema?._zod?.optout === "optional";
      doc.write(`const ${id} = ${parseStr(key)};`);
      if (isOptionalIn && isOptionalOut) {
        doc.write(`
        if (${id}.issues.length) {
          if (${k} in input) {
            payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
              ...iss,
              path: iss.path ? [${k}, ...iss.path] : [${k}]
            })));
          }
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      } else if (!isOptionalIn) {
        doc.write(`
        const ${id}_present = ${k} in input;
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
        }

        if (${id}_present) {
          if (${id}.value === undefined) {
            newResult[${k}] = undefined;
          } else {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
      } else {
        doc.write(`
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      }
    }
    doc.write(`payload.value = newResult;`);
    doc.write(`return payload;`);
    const fn = doc.compile();
    return (payload, ctx) => fn(shape, payload, ctx);
  };
  let fastpass;
  const isObject2 = isObject;
  const jit = !globalConfig.jitless;
  const allowsEval2 = allowsEval;
  const fastEnabled = jit && allowsEval2.value;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
      if (!fastpass)
        fastpass = generateFastpass(def.shape);
      payload = fastpass(payload, ctx);
      if (!catchall)
        return payload;
      return handleCatchall([], input, payload, ctx, value, inst);
    }
    return superParse(payload, ctx);
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  const nonaborted = results.filter((r) => !aborted(r));
  if (nonaborted.length === 1) {
    final.value = nonaborted[0].value;
    return nonaborted[0];
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.options.some((o) => o._zod.optin === "optional") ? "optional" : undefined);
  defineLazy(inst._zod, "optout", () => def.options.some((o) => o._zod.optout === "optional") ? "optional" : undefined);
  defineLazy(inst._zod, "values", () => {
    if (def.options.every((o) => o._zod.values)) {
      return new Set(def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return;
  });
  defineLazy(inst._zod, "pattern", () => {
    if (def.options.every((o) => o._zod.pattern)) {
      const patterns = def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return;
  });
  const first = def.options.length === 1 ? def.options[0]._zod.run : null;
  inst._zod.parse = (payload, ctx) => {
    if (first) {
      return first(payload, ctx);
    }
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results) => {
      return handleUnionResults(results, payload, inst, ctx);
    });
  };
});
var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    const left = def.left._zod.run({ value: input, issues: [] }, ctx);
    const right = def.right._zod.run({ value: input, issues: [] }, ctx);
    const async = left instanceof Promise || right instanceof Promise;
    if (async) {
      return Promise.all([left, right]).then(([left, right]) => {
        return handleIntersectionResults(payload, left, right);
      });
    }
    return handleIntersectionResults(payload, left, right);
  };
});
function mergeValues(a, b) {
  if (a === b) {
    return { valid: true, data: a };
  }
  if (a instanceof Date && b instanceof Date && +a === +b) {
    return { valid: true, data: a };
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const bKeys = Object.keys(b);
    const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return { valid: false, mergeErrorPath: [] };
    }
    const newArray = [];
    for (let index = 0;index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  }
  return { valid: false, mergeErrorPath: [] };
}
function handleIntersectionResults(result, left, right) {
  const unrecKeys = new Map;
  let unrecIssue;
  for (const iss of left.issues) {
    if (iss.code === "unrecognized_keys") {
      unrecIssue ?? (unrecIssue = iss);
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).l = true;
      }
    } else {
      result.issues.push(iss);
    }
  }
  for (const iss of right.issues) {
    if (iss.code === "unrecognized_keys") {
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).r = true;
      }
    } else {
      result.issues.push(iss);
    }
  }
  const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
  if (bothKeys.length && unrecIssue) {
    result.issues.push({ ...unrecIssue, keys: bothKeys });
  }
  if (aborted(result))
    return result;
  const merged = mergeValues(left.value, right.value);
  if (!merged.valid) {
    throw new Error(`Unmergable intersection. Error path: ` + `${JSON.stringify(merged.mergeErrorPath)}`);
  }
  result.value = merged.data;
  return result;
}
var $ZodRecord = /* @__PURE__ */ $constructor("$ZodRecord", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isPlainObject(input)) {
      payload.issues.push({
        expected: "record",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    const values = def.keyType._zod.values;
    if (values) {
      payload.value = {};
      const recordKeys = new Set;
      for (const key of values) {
        if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
          recordKeys.add(typeof key === "number" ? key.toString() : key);
          const keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
          if (keyResult instanceof Promise) {
            throw new Error("Async schemas not supported in object keys currently");
          }
          if (keyResult.issues.length) {
            payload.issues.push({
              code: "invalid_key",
              origin: "record",
              issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
              input: key,
              path: [key],
              inst
            });
            continue;
          }
          const outKey = keyResult.value;
          const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
          if (result instanceof Promise) {
            proms.push(result.then((result) => {
              if (result.issues.length) {
                payload.issues.push(...prefixIssues(key, result.issues));
              }
              payload.value[outKey] = result.value;
            }));
          } else {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[outKey] = result.value;
          }
        }
      }
      let unrecognized;
      for (const key in input) {
        if (!recordKeys.has(key)) {
          unrecognized = unrecognized ?? [];
          unrecognized.push(key);
        }
      }
      if (unrecognized && unrecognized.length > 0) {
        payload.issues.push({
          code: "unrecognized_keys",
          input,
          inst,
          keys: unrecognized
        });
      }
    } else {
      payload.value = {};
      for (const key of Reflect.ownKeys(input)) {
        if (key === "__proto__")
          continue;
        if (!Object.prototype.propertyIsEnumerable.call(input, key))
          continue;
        let keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
        if (keyResult instanceof Promise) {
          throw new Error("Async schemas not supported in object keys currently");
        }
        const checkNumericKey = typeof key === "string" && number.test(key) && keyResult.issues.length;
        if (checkNumericKey) {
          const retryResult = def.keyType._zod.run({ value: Number(key), issues: [] }, ctx);
          if (retryResult instanceof Promise) {
            throw new Error("Async schemas not supported in object keys currently");
          }
          if (retryResult.issues.length === 0) {
            keyResult = retryResult;
          }
        }
        if (keyResult.issues.length) {
          if (def.mode === "loose") {
            payload.value[key] = input[key];
          } else {
            payload.issues.push({
              code: "invalid_key",
              origin: "record",
              issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
              input: key,
              path: [key],
              inst
            });
          }
          continue;
        }
        const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
        if (result instanceof Promise) {
          proms.push(result.then((result) => {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[keyResult.value] = result.value;
          }));
        } else {
          if (result.issues.length) {
            payload.issues.push(...prefixIssues(key, result.issues));
          }
          payload.value[keyResult.value] = result.value;
        }
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  const valuesSet = new Set(values);
  inst._zod.values = valuesSet;
  inst._zod.pattern = new RegExp(`^(${values.filter((k) => propertyKeyTypes.has(typeof k)).map((o) => typeof o === "string" ? escapeRegex(o) : o.toString()).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (valuesSet.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    const _out = def.transform(payload.value, payload);
    if (ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output) => {
        payload.value = output;
        payload.fallback = true;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError;
    }
    payload.value = _out;
    payload.fallback = true;
    return payload;
  };
});
function handleOptionalResult(result, input) {
  if (input === undefined && (result.issues.length || result.fallback)) {
    return { issues: [], value: undefined };
  }
  return result;
}
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.optout = "optional";
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? new Set([...def.innerType._zod.values, undefined]) : undefined;
  });
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    if (def.innerType._zod.optin === "optional") {
      const input = payload.value;
      const result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise)
        return result.then((r) => handleOptionalResult(r, input));
      return handleOptionalResult(result, input);
    }
    if (payload.value === undefined) {
      return payload;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodExactOptional = /* @__PURE__ */ $constructor("$ZodExactOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "pattern", () => def.innerType._zod.pattern);
  inst._zod.parse = (payload, ctx) => {
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : undefined;
  });
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? new Set([...def.innerType._zod.values, null]) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === undefined) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => handleDefaultResult(result, def));
    }
    return handleDefaultResult(result, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === undefined) {
    payload.value = def.defaultValue;
  }
  return payload;
}
var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === undefined) {
      payload.value = def.defaultValue;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => {
    const v = def.innerType._zod.values;
    return v ? new Set([...v].filter((x) => x !== undefined)) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => handleNonOptionalResult(result, inst));
    }
    return handleNonOptionalResult(result, inst);
  };
});
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === undefined) {
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  }
  return payload;
}
var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => {
        payload.value = result.value;
        if (result.issues.length) {
          payload.value = def.catchValue({
            ...payload,
            error: {
              issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
            },
            input: payload.value
          });
          payload.issues = [];
          payload.fallback = true;
        }
        return payload;
      });
    }
    payload.value = result.value;
    if (result.issues.length) {
      payload.value = def.catchValue({
        ...payload,
        error: {
          issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
        },
        input: payload.value
      });
      payload.issues = [];
      payload.fallback = true;
    }
    return payload;
  };
});
var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => def.in._zod.values);
  defineLazy(inst._zod, "optin", () => def.in._zod.optin);
  defineLazy(inst._zod, "optout", () => def.out._zod.optout);
  defineLazy(inst._zod, "propValues", () => def.in._zod.propValues);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      const right = def.out._zod.run(payload, ctx);
      if (right instanceof Promise) {
        return right.then((right) => handlePipeResult(right, def.in, ctx));
      }
      return handlePipeResult(right, def.in, ctx);
    }
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left) => handlePipeResult(left, def.out, ctx));
    }
    return handlePipeResult(left, def.out, ctx);
  };
});
function handlePipeResult(left, next, ctx) {
  if (left.issues.length) {
    left.aborted = true;
    return left;
  }
  return next._zod.run({ value: left.value, issues: left.issues, fallback: left.fallback }, ctx);
}
var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "propValues", () => def.innerType._zod.propValues);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "optin", () => def.innerType?._zod?.optin);
  defineLazy(inst._zod, "optout", () => def.innerType?._zod?.optout);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then(handleReadonlyResult);
    }
    return handleReadonlyResult(result);
  };
});
function handleReadonlyResult(payload) {
  payload.value = Object.freeze(payload.value);
  return payload;
}
var $ZodLazy = /* @__PURE__ */ $constructor("$ZodLazy", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "innerType", () => {
    const d = def;
    if (!d._cachedInner)
      d._cachedInner = def.getter();
    return d._cachedInner;
  });
  defineLazy(inst._zod, "pattern", () => inst._zod.innerType?._zod?.pattern);
  defineLazy(inst._zod, "propValues", () => inst._zod.innerType?._zod?.propValues);
  defineLazy(inst._zod, "optin", () => inst._zod.innerType?._zod?.optin ?? undefined);
  defineLazy(inst._zod, "optout", () => inst._zod.innerType?._zod?.optout ?? undefined);
  inst._zod.parse = (payload, ctx) => {
    const inner = inst._zod.innerType;
    return inner._zod.run(payload, ctx);
  };
});
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r) => handleRefineResult(r, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      path: [...inst._zod.def.path ?? []],
      continue: !inst._zod.def.abort
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}
// ../node_modules/zod/v4/core/registries.js
var _a2;
var $output = Symbol("ZodOutput");
var $input = Symbol("ZodInput");

class $ZodRegistry {
  constructor() {
    this._map = new WeakMap;
    this._idmap = new Map;
  }
  add(schema, ..._meta) {
    const meta = _meta[0];
    this._map.set(schema, meta);
    if (meta && typeof meta === "object" && "id" in meta) {
      this._idmap.set(meta.id, schema);
    }
    return this;
  }
  clear() {
    this._map = new WeakMap;
    this._idmap = new Map;
    return this;
  }
  remove(schema) {
    const meta = this._map.get(schema);
    if (meta && typeof meta === "object" && "id" in meta) {
      this._idmap.delete(meta.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      const f = { ...pm, ...this._map.get(schema) };
      return Object.keys(f).length ? f : undefined;
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
}
function registry() {
  return new $ZodRegistry;
}
(_a2 = globalThis).__zod_globalRegistry ?? (_a2.__zod_globalRegistry = registry());
var globalRegistry = globalThis.__zod_globalRegistry;
// ../node_modules/zod/v4/core/api.js
function _string(Class, params) {
  return new Class({
    type: "string",
    ...normalizeParams(params)
  });
}
function _email(Class, params) {
  return new Class({
    type: "string",
    format: "email",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _guid(Class, params) {
  return new Class({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuid(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuidv4(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v4",
    ...normalizeParams(params)
  });
}
function _uuidv6(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v6",
    ...normalizeParams(params)
  });
}
function _uuidv7(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v7",
    ...normalizeParams(params)
  });
}
function _url(Class, params) {
  return new Class({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _emoji2(Class, params) {
  return new Class({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _nanoid(Class, params) {
  return new Class({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid(Class, params) {
  return new Class({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid2(Class, params) {
  return new Class({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ulid(Class, params) {
  return new Class({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _xid(Class, params) {
  return new Class({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ksuid(Class, params) {
  return new Class({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv4(Class, params) {
  return new Class({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv6(Class, params) {
  return new Class({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv4(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv6(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64(Class, params) {
  return new Class({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64url(Class, params) {
  return new Class({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _e164(Class, params) {
  return new Class({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _jwt(Class, params) {
  return new Class({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _isoDateTime(Class, params) {
  return new Class({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: false,
    local: false,
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDate(Class, params) {
  return new Class({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _isoTime(Class, params) {
  return new Class({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDuration(Class, params) {
  return new Class({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _number(Class, params) {
  return new Class({
    type: "number",
    checks: [],
    ...normalizeParams(params)
  });
}
function _int(Class, params) {
  return new Class({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
function _boolean(Class, params) {
  return new Class({
    type: "boolean",
    ...normalizeParams(params)
  });
}
function _null2(Class, params) {
  return new Class({
    type: "null",
    ...normalizeParams(params)
  });
}
function _unknown(Class) {
  return new Class({
    type: "unknown"
  });
}
function _never(Class, params) {
  return new Class({
    type: "never",
    ...normalizeParams(params)
  });
}
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
function _normalize(form) {
  return _overwrite((input) => input.normalize(form));
}
function _trim() {
  return _overwrite((input) => input.trim());
}
function _toLowerCase() {
  return _overwrite((input) => input.toLowerCase());
}
function _toUpperCase() {
  return _overwrite((input) => input.toUpperCase());
}
function _slugify() {
  return _overwrite((input) => slugify(input));
}
function _array(Class, element, params) {
  return new Class({
    type: "array",
    element,
    ...normalizeParams(params)
  });
}
function _refine(Class, fn, _params) {
  const schema = new Class({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
function _superRefine(fn, params) {
  const ch = _check((payload) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, ch._zod.def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = ch);
        _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
        payload.issues.push(issue(_issue));
      }
    };
    return fn(payload.value, payload);
  }, params);
  return ch;
}
function _check(fn, params) {
  const ch = new $ZodCheck({
    check: "custom",
    ...normalizeParams(params)
  });
  ch._zod.check = fn;
  return ch;
}
// ../node_modules/zod/v4/core/to-json-schema.js
function initializeContext(params) {
  let target = params?.target ?? "draft-2020-12";
  if (target === "draft-4")
    target = "draft-04";
  if (target === "draft-7")
    target = "draft-07";
  return {
    processors: params.processors ?? {},
    metadataRegistry: params?.metadata ?? globalRegistry,
    target,
    unrepresentable: params?.unrepresentable ?? "throw",
    override: params?.override ?? (() => {}),
    io: params?.io ?? "output",
    counter: 0,
    seen: new Map,
    cycles: params?.cycles ?? "ref",
    reused: params?.reused ?? "inline",
    external: params?.external ?? undefined
  };
}
function process(schema, ctx, _params = { path: [], schemaPath: [] }) {
  var _a;
  const def = schema._zod.def;
  const seen = ctx.seen.get(schema);
  if (seen) {
    seen.count++;
    const isCycle = _params.schemaPath.includes(schema);
    if (isCycle) {
      seen.cycle = _params.path;
    }
    return seen.schema;
  }
  const result = { schema: {}, count: 1, cycle: undefined, path: _params.path };
  ctx.seen.set(schema, result);
  const overrideSchema = schema._zod.toJSONSchema?.();
  if (overrideSchema) {
    result.schema = overrideSchema;
  } else {
    const params = {
      ..._params,
      schemaPath: [..._params.schemaPath, schema],
      path: _params.path
    };
    if (schema._zod.processJSONSchema) {
      schema._zod.processJSONSchema(ctx, result.schema, params);
    } else {
      const _json = result.schema;
      const processor = ctx.processors[def.type];
      if (!processor) {
        throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
      }
      processor(schema, ctx, _json, params);
    }
    const parent = schema._zod.parent;
    if (parent) {
      if (!result.ref)
        result.ref = parent;
      process(parent, ctx, params);
      ctx.seen.get(parent).isParent = true;
    }
  }
  const meta = ctx.metadataRegistry.get(schema);
  if (meta)
    Object.assign(result.schema, meta);
  if (ctx.io === "input" && isTransforming(schema)) {
    delete result.schema.examples;
    delete result.schema.default;
  }
  if (ctx.io === "input" && "_prefault" in result.schema)
    (_a = result.schema).default ?? (_a.default = result.schema._prefault);
  delete result.schema._prefault;
  const _result = ctx.seen.get(schema);
  return _result.schema;
}
function extractDefs(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const idToSchema = new Map;
  for (const entry of ctx.seen.entries()) {
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      const existing = idToSchema.get(id);
      if (existing && existing !== entry[0]) {
        throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
      }
      idToSchema.set(id, entry[0]);
    }
  }
  const makeURI = (entry) => {
    const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
    if (ctx.external) {
      const externalId = ctx.external.registry.get(entry[0])?.id;
      const uriGenerator = ctx.external.uri ?? ((id) => id);
      if (externalId) {
        return { ref: uriGenerator(externalId) };
      }
      const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
      entry[1].defId = id;
      return { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${id}` };
    }
    if (entry[1] === root) {
      return { ref: "#" };
    }
    const uriPrefix = `#`;
    const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
    const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
    return { defId, ref: defUriPrefix + defId };
  };
  const extractToDef = (entry) => {
    if (entry[1].schema.$ref) {
      return;
    }
    const seen = entry[1];
    const { ref, defId } = makeURI(entry);
    seen.def = { ...seen.schema };
    if (defId)
      seen.defId = defId;
    const schema = seen.schema;
    for (const key in schema) {
      delete schema[key];
    }
    schema.$ref = ref;
  };
  if (ctx.cycles === "throw") {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.cycle) {
        throw new Error("Cycle detected: " + `#/${seen.cycle?.join("/")}/<root>` + '\n\nSet the `cycles` parameter to `"ref"` to resolve cyclical schemas with defs.');
      }
    }
  }
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (schema === entry[0]) {
      extractToDef(entry);
      continue;
    }
    if (ctx.external) {
      const ext = ctx.external.registry.get(entry[0])?.id;
      if (schema !== entry[0] && ext) {
        extractToDef(entry);
        continue;
      }
    }
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      extractToDef(entry);
      continue;
    }
    if (seen.cycle) {
      extractToDef(entry);
      continue;
    }
    if (seen.count > 1) {
      if (ctx.reused === "ref") {
        extractToDef(entry);
        continue;
      }
    }
  }
}
function finalize(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const flattenRef = (zodSchema) => {
    const seen = ctx.seen.get(zodSchema);
    if (seen.ref === null)
      return;
    const schema = seen.def ?? seen.schema;
    const _cached = { ...schema };
    const ref = seen.ref;
    seen.ref = null;
    if (ref) {
      flattenRef(ref);
      const refSeen = ctx.seen.get(ref);
      const refSchema = refSeen.schema;
      if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
        schema.allOf = schema.allOf ?? [];
        schema.allOf.push(refSchema);
      } else {
        Object.assign(schema, refSchema);
      }
      Object.assign(schema, _cached);
      const isParentRef = zodSchema._zod.parent === ref;
      if (isParentRef) {
        for (const key in schema) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (!(key in _cached)) {
            delete schema[key];
          }
        }
      }
      if (refSchema.$ref && refSeen.def) {
        for (const key in schema) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key])) {
            delete schema[key];
          }
        }
      }
    }
    const parent = zodSchema._zod.parent;
    if (parent && parent !== ref) {
      flattenRef(parent);
      const parentSeen = ctx.seen.get(parent);
      if (parentSeen?.schema.$ref) {
        schema.$ref = parentSeen.schema.$ref;
        if (parentSeen.def) {
          for (const key in schema) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key])) {
              delete schema[key];
            }
          }
        }
      }
    }
    ctx.override({
      zodSchema,
      jsonSchema: schema,
      path: seen.path ?? []
    });
  };
  for (const entry of [...ctx.seen.entries()].reverse()) {
    flattenRef(entry[0]);
  }
  const result = {};
  if (ctx.target === "draft-2020-12") {
    result.$schema = "https://json-schema.org/draft/2020-12/schema";
  } else if (ctx.target === "draft-07") {
    result.$schema = "http://json-schema.org/draft-07/schema#";
  } else if (ctx.target === "draft-04") {
    result.$schema = "http://json-schema.org/draft-04/schema#";
  } else if (ctx.target === "openapi-3.0") {}
  if (ctx.external?.uri) {
    const id = ctx.external.registry.get(schema)?.id;
    if (!id)
      throw new Error("Schema is missing an `id` property");
    result.$id = ctx.external.uri(id);
  }
  Object.assign(result, root.def ?? root.schema);
  const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
  if (rootMetaId !== undefined && result.id === rootMetaId)
    delete result.id;
  const defs = ctx.external?.defs ?? {};
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (seen.def && seen.defId) {
      if (seen.def.id === seen.defId)
        delete seen.def.id;
      defs[seen.defId] = seen.def;
    }
  }
  if (ctx.external) {} else {
    if (Object.keys(defs).length > 0) {
      if (ctx.target === "draft-2020-12") {
        result.$defs = defs;
      } else {
        result.definitions = defs;
      }
    }
  }
  try {
    const finalized = JSON.parse(JSON.stringify(result));
    Object.defineProperty(finalized, "~standard", {
      value: {
        ...schema["~standard"],
        jsonSchema: {
          input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
          output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
        }
      },
      enumerable: false,
      writable: false
    });
    return finalized;
  } catch (_err) {
    throw new Error("Error converting schema to JSON.");
  }
}
function isTransforming(_schema, _ctx) {
  const ctx = _ctx ?? { seen: new Set };
  if (ctx.seen.has(_schema))
    return false;
  ctx.seen.add(_schema);
  const def = _schema._zod.def;
  if (def.type === "transform")
    return true;
  if (def.type === "array")
    return isTransforming(def.element, ctx);
  if (def.type === "set")
    return isTransforming(def.valueType, ctx);
  if (def.type === "lazy")
    return isTransforming(def.getter(), ctx);
  if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault") {
    return isTransforming(def.innerType, ctx);
  }
  if (def.type === "intersection") {
    return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
  }
  if (def.type === "record" || def.type === "map") {
    return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
  }
  if (def.type === "pipe") {
    if (_schema._zod.traits.has("$ZodCodec"))
      return true;
    return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
  }
  if (def.type === "object") {
    for (const key in def.shape) {
      if (isTransforming(def.shape[key], ctx))
        return true;
    }
    return false;
  }
  if (def.type === "union") {
    for (const option of def.options) {
      if (isTransforming(option, ctx))
        return true;
    }
    return false;
  }
  if (def.type === "tuple") {
    for (const item of def.items) {
      if (isTransforming(item, ctx))
        return true;
    }
    if (def.rest && isTransforming(def.rest, ctx))
      return true;
    return false;
  }
  return false;
}
var createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
  const ctx = initializeContext({ ...params, processors });
  process(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};
var createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
  const { libraryOptions, target } = params ?? {};
  const ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
  process(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};
// ../node_modules/zod/v4/core/json-schema-processors.js
var formatMap = {
  guid: "uuid",
  url: "uri",
  datetime: "date-time",
  json_string: "json-string",
  regex: ""
};
var stringProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  json.type = "string";
  const { minimum, maximum, format, patterns, contentEncoding } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minLength = minimum;
  if (typeof maximum === "number")
    json.maxLength = maximum;
  if (format) {
    json.format = formatMap[format] ?? format;
    if (json.format === "")
      delete json.format;
    if (format === "time") {
      delete json.format;
    }
  }
  if (contentEncoding)
    json.contentEncoding = contentEncoding;
  if (patterns && patterns.size > 0) {
    const regexes = [...patterns];
    if (regexes.length === 1)
      json.pattern = regexes[0].source;
    else if (regexes.length > 1) {
      json.allOf = [
        ...regexes.map((regex) => ({
          ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
          pattern: regex.source
        }))
      ];
    }
  }
};
var numberProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  const { minimum, maximum, format, multipleOf, exclusiveMaximum, exclusiveMinimum } = schema._zod.bag;
  if (typeof format === "string" && format.includes("int"))
    json.type = "integer";
  else
    json.type = "number";
  const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
  const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
  const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
  if (exMin) {
    if (legacy) {
      json.minimum = exclusiveMinimum;
      json.exclusiveMinimum = true;
    } else {
      json.exclusiveMinimum = exclusiveMinimum;
    }
  } else if (typeof minimum === "number") {
    json.minimum = minimum;
  }
  if (exMax) {
    if (legacy) {
      json.maximum = exclusiveMaximum;
      json.exclusiveMaximum = true;
    } else {
      json.exclusiveMaximum = exclusiveMaximum;
    }
  } else if (typeof maximum === "number") {
    json.maximum = maximum;
  }
  if (typeof multipleOf === "number")
    json.multipleOf = multipleOf;
};
var booleanProcessor = (_schema, _ctx, json, _params) => {
  json.type = "boolean";
};
var nullProcessor = (_schema, ctx, json, _params) => {
  if (ctx.target === "openapi-3.0") {
    json.type = "string";
    json.nullable = true;
    json.enum = [null];
  } else {
    json.type = "null";
  }
};
var neverProcessor = (_schema, _ctx, json, _params) => {
  json.not = {};
};
var unknownProcessor = (_schema, _ctx, _json, _params) => {};
var enumProcessor = (schema, _ctx, json, _params) => {
  const def = schema._zod.def;
  const values = getEnumValues(def.entries);
  if (values.every((v) => typeof v === "number"))
    json.type = "number";
  if (values.every((v) => typeof v === "string"))
    json.type = "string";
  json.enum = values;
};
var customProcessor = (_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Custom types cannot be represented in JSON Schema");
  }
};
var transformProcessor = (_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Transforms cannot be represented in JSON Schema");
  }
};
var arrayProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const { minimum, maximum } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
  json.type = "array";
  json.items = process(def.element, ctx, {
    ...params,
    path: [...params.path, "items"]
  });
};
var objectProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  json.properties = {};
  const shape = def.shape;
  for (const key in shape) {
    json.properties[key] = process(shape[key], ctx, {
      ...params,
      path: [...params.path, "properties", key]
    });
  }
  const allKeys = new Set(Object.keys(shape));
  const requiredKeys = new Set([...allKeys].filter((key) => {
    const v = def.shape[key]._zod;
    if (ctx.io === "input") {
      return v.optin === undefined;
    } else {
      return v.optout === undefined;
    }
  }));
  if (requiredKeys.size > 0) {
    json.required = Array.from(requiredKeys);
  }
  if (def.catchall?._zod.def.type === "never") {
    json.additionalProperties = false;
  } else if (!def.catchall) {
    if (ctx.io === "output")
      json.additionalProperties = false;
  } else if (def.catchall) {
    json.additionalProperties = process(def.catchall, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
};
var unionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const isExclusive = def.inclusive === false;
  const options = def.options.map((x, i) => process(x, ctx, {
    ...params,
    path: [...params.path, isExclusive ? "oneOf" : "anyOf", i]
  }));
  if (isExclusive) {
    json.oneOf = options;
  } else {
    json.anyOf = options;
  }
};
var intersectionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const a = process(def.left, ctx, {
    ...params,
    path: [...params.path, "allOf", 0]
  });
  const b = process(def.right, ctx, {
    ...params,
    path: [...params.path, "allOf", 1]
  });
  const isSimpleIntersection = (val) => ("allOf" in val) && Object.keys(val).length === 1;
  const allOf = [
    ...isSimpleIntersection(a) ? a.allOf : [a],
    ...isSimpleIntersection(b) ? b.allOf : [b]
  ];
  json.allOf = allOf;
};
var recordProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  const keyType = def.keyType;
  const keyBag = keyType._zod.bag;
  const patterns = keyBag?.patterns;
  if (def.mode === "loose" && patterns && patterns.size > 0) {
    const valueSchema = process(def.valueType, ctx, {
      ...params,
      path: [...params.path, "patternProperties", "*"]
    });
    json.patternProperties = {};
    for (const pattern of patterns) {
      json.patternProperties[pattern.source] = valueSchema;
    }
  } else {
    if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") {
      json.propertyNames = process(def.keyType, ctx, {
        ...params,
        path: [...params.path, "propertyNames"]
      });
    }
    json.additionalProperties = process(def.valueType, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
  const keyValues = keyType._zod.values;
  if (keyValues) {
    const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
    if (validKeyValues.length > 0) {
      json.required = validKeyValues;
    }
  }
};
var nullableProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const inner = process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  if (ctx.target === "openapi-3.0") {
    seen.ref = def.innerType;
    json.nullable = true;
  } else {
    json.anyOf = [inner, { type: "null" }];
  }
};
var nonoptionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var defaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.default = JSON.parse(JSON.stringify(def.defaultValue));
};
var prefaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  if (ctx.io === "input")
    json._prefault = JSON.parse(JSON.stringify(def.defaultValue));
};
var catchProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let catchValue;
  try {
    catchValue = def.catchValue(undefined);
  } catch {
    throw new Error("Dynamic catch values are not supported in JSON Schema");
  }
  json.default = catchValue;
};
var pipeProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  const inIsTransform = def.in._zod.traits.has("$ZodTransform");
  const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
  process(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
};
var readonlyProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.readOnly = true;
};
var optionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var lazyProcessor = (schema, ctx, _json, params) => {
  const innerType = schema._zod.innerType;
  process(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
};
// ../node_modules/zod/v4/classic/iso.js
var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
  $ZodISODateTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function datetime2(params) {
  return _isoDateTime(ZodISODateTime, params);
}
var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
  $ZodISODate.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function date2(params) {
  return _isoDate(ZodISODate, params);
}
var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
  $ZodISOTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function time2(params) {
  return _isoTime(ZodISOTime, params);
}
var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
  $ZodISODuration.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function duration2(params) {
  return _isoDuration(ZodISODuration, params);
}

// ../node_modules/zod/v4/classic/errors.js
var initializer2 = (inst, issues) => {
  $ZodError.init(inst, issues);
  inst.name = "ZodError";
  Object.defineProperties(inst, {
    format: {
      value: (mapper) => formatError(inst, mapper)
    },
    flatten: {
      value: (mapper) => flattenError(inst, mapper)
    },
    addIssue: {
      value: (issue) => {
        inst.issues.push(issue);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }
    },
    addIssues: {
      value: (issues) => {
        inst.issues.push(...issues);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }
    },
    isEmpty: {
      get() {
        return inst.issues.length === 0;
      }
    }
  });
};
var ZodRealError = /* @__PURE__ */ $constructor("ZodError", initializer2, {
  Parent: Error
});

// ../node_modules/zod/v4/classic/parse.js
var parse3 = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync2 = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse2 = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync2 = /* @__PURE__ */ _safeParseAsync(ZodRealError);
var encode = /* @__PURE__ */ _encode(ZodRealError);
var decode = /* @__PURE__ */ _decode(ZodRealError);
var encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
var decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
var safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
var safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
var safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
var safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);

// ../node_modules/zod/v4/classic/schemas.js
var _installedGroups = /* @__PURE__ */ new WeakMap;
function _installLazyMethods(inst, group, methods) {
  const proto = Object.getPrototypeOf(inst);
  let installed = _installedGroups.get(proto);
  if (!installed) {
    installed = new Set;
    _installedGroups.set(proto, installed);
  }
  if (installed.has(group))
    return;
  installed.add(group);
  for (const key in methods) {
    const fn = methods[key];
    Object.defineProperty(proto, key, {
      configurable: true,
      enumerable: false,
      get() {
        const bound = fn.bind(this);
        Object.defineProperty(this, key, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: bound
        });
        return bound;
      },
      set(v) {
        Object.defineProperty(this, key, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: v
        });
      }
    });
  }
}
var ZodType = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
  $ZodType.init(inst, def);
  Object.assign(inst["~standard"], {
    jsonSchema: {
      input: createStandardJSONSchemaMethod(inst, "input"),
      output: createStandardJSONSchemaMethod(inst, "output")
    }
  });
  inst.toJSONSchema = createToJSONSchemaMethod(inst, {});
  inst.def = def;
  inst.type = def.type;
  Object.defineProperty(inst, "_def", { value: def });
  inst.parse = (data, params) => parse3(inst, data, params, { callee: inst.parse });
  inst.safeParse = (data, params) => safeParse2(inst, data, params);
  inst.parseAsync = async (data, params) => parseAsync2(inst, data, params, { callee: inst.parseAsync });
  inst.safeParseAsync = async (data, params) => safeParseAsync2(inst, data, params);
  inst.spa = inst.safeParseAsync;
  inst.encode = (data, params) => encode(inst, data, params);
  inst.decode = (data, params) => decode(inst, data, params);
  inst.encodeAsync = async (data, params) => encodeAsync(inst, data, params);
  inst.decodeAsync = async (data, params) => decodeAsync(inst, data, params);
  inst.safeEncode = (data, params) => safeEncode(inst, data, params);
  inst.safeDecode = (data, params) => safeDecode(inst, data, params);
  inst.safeEncodeAsync = async (data, params) => safeEncodeAsync(inst, data, params);
  inst.safeDecodeAsync = async (data, params) => safeDecodeAsync(inst, data, params);
  _installLazyMethods(inst, "ZodType", {
    check(...chks) {
      const def = this.def;
      return this.clone(mergeDefs(def, {
        checks: [
          ...def.checks ?? [],
          ...chks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
        ]
      }), { parent: true });
    },
    with(...chks) {
      return this.check(...chks);
    },
    clone(def, params) {
      return clone(this, def, params);
    },
    brand() {
      return this;
    },
    register(reg, meta) {
      reg.add(this, meta);
      return this;
    },
    refine(check, params) {
      return this.check(refine(check, params));
    },
    superRefine(refinement, params) {
      return this.check(superRefine(refinement, params));
    },
    overwrite(fn) {
      return this.check(_overwrite(fn));
    },
    optional() {
      return optional(this);
    },
    exactOptional() {
      return exactOptional(this);
    },
    nullable() {
      return nullable(this);
    },
    nullish() {
      return optional(nullable(this));
    },
    nonoptional(params) {
      return nonoptional(this, params);
    },
    array() {
      return array(this);
    },
    or(arg) {
      return union([this, arg]);
    },
    and(arg) {
      return intersection(this, arg);
    },
    transform(tx) {
      return pipe(this, transform(tx));
    },
    default(d) {
      return _default(this, d);
    },
    prefault(d) {
      return prefault(this, d);
    },
    catch(params) {
      return _catch(this, params);
    },
    pipe(target) {
      return pipe(this, target);
    },
    readonly() {
      return readonly(this);
    },
    describe(description) {
      const cl = this.clone();
      globalRegistry.add(cl, { description });
      return cl;
    },
    meta(...args) {
      if (args.length === 0)
        return globalRegistry.get(this);
      const cl = this.clone();
      globalRegistry.add(cl, args[0]);
      return cl;
    },
    isOptional() {
      return this.safeParse(undefined).success;
    },
    isNullable() {
      return this.safeParse(null).success;
    },
    apply(fn) {
      return fn(this);
    }
  });
  Object.defineProperty(inst, "description", {
    get() {
      return globalRegistry.get(inst)?.description;
    },
    configurable: true
  });
  return inst;
});
var _ZodString = /* @__PURE__ */ $constructor("_ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
  const bag = inst._zod.bag;
  inst.format = bag.format ?? null;
  inst.minLength = bag.minimum ?? null;
  inst.maxLength = bag.maximum ?? null;
  _installLazyMethods(inst, "_ZodString", {
    regex(...args) {
      return this.check(_regex(...args));
    },
    includes(...args) {
      return this.check(_includes(...args));
    },
    startsWith(...args) {
      return this.check(_startsWith(...args));
    },
    endsWith(...args) {
      return this.check(_endsWith(...args));
    },
    min(...args) {
      return this.check(_minLength(...args));
    },
    max(...args) {
      return this.check(_maxLength(...args));
    },
    length(...args) {
      return this.check(_length(...args));
    },
    nonempty(...args) {
      return this.check(_minLength(1, ...args));
    },
    lowercase(params) {
      return this.check(_lowercase(params));
    },
    uppercase(params) {
      return this.check(_uppercase(params));
    },
    trim() {
      return this.check(_trim());
    },
    normalize(...args) {
      return this.check(_normalize(...args));
    },
    toLowerCase() {
      return this.check(_toLowerCase());
    },
    toUpperCase() {
      return this.check(_toUpperCase());
    },
    slugify() {
      return this.check(_slugify());
    }
  });
});
var ZodString = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  _ZodString.init(inst, def);
  inst.email = (params) => inst.check(_email(ZodEmail, params));
  inst.url = (params) => inst.check(_url(ZodURL, params));
  inst.jwt = (params) => inst.check(_jwt(ZodJWT, params));
  inst.emoji = (params) => inst.check(_emoji2(ZodEmoji, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.uuid = (params) => inst.check(_uuid(ZodUUID, params));
  inst.uuidv4 = (params) => inst.check(_uuidv4(ZodUUID, params));
  inst.uuidv6 = (params) => inst.check(_uuidv6(ZodUUID, params));
  inst.uuidv7 = (params) => inst.check(_uuidv7(ZodUUID, params));
  inst.nanoid = (params) => inst.check(_nanoid(ZodNanoID, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.cuid = (params) => inst.check(_cuid(ZodCUID, params));
  inst.cuid2 = (params) => inst.check(_cuid2(ZodCUID2, params));
  inst.ulid = (params) => inst.check(_ulid(ZodULID, params));
  inst.base64 = (params) => inst.check(_base64(ZodBase64, params));
  inst.base64url = (params) => inst.check(_base64url(ZodBase64URL, params));
  inst.xid = (params) => inst.check(_xid(ZodXID, params));
  inst.ksuid = (params) => inst.check(_ksuid(ZodKSUID, params));
  inst.ipv4 = (params) => inst.check(_ipv4(ZodIPv4, params));
  inst.ipv6 = (params) => inst.check(_ipv6(ZodIPv6, params));
  inst.cidrv4 = (params) => inst.check(_cidrv4(ZodCIDRv4, params));
  inst.cidrv6 = (params) => inst.check(_cidrv6(ZodCIDRv6, params));
  inst.e164 = (params) => inst.check(_e164(ZodE164, params));
  inst.datetime = (params) => inst.check(datetime2(params));
  inst.date = (params) => inst.check(date2(params));
  inst.time = (params) => inst.check(time2(params));
  inst.duration = (params) => inst.check(duration2(params));
});
function string2(params) {
  return _string(ZodString, params);
}
var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  _ZodString.init(inst, def);
});
var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
  $ZodEmail.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
  $ZodGUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
  $ZodEmoji.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
  $ZodNanoID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
  $ZodCUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
  $ZodCUID2.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
  $ZodULID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
  $ZodXID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
  $ZodKSUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
  $ZodIPv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
  $ZodIPv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
  $ZodCIDRv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
  $ZodCIDRv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
  $ZodBase64.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
  $ZodBase64URL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
  $ZodE164.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
  $ZodJWT.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNumber = /* @__PURE__ */ $constructor("ZodNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
  _installLazyMethods(inst, "ZodNumber", {
    gt(value, params) {
      return this.check(_gt(value, params));
    },
    gte(value, params) {
      return this.check(_gte(value, params));
    },
    min(value, params) {
      return this.check(_gte(value, params));
    },
    lt(value, params) {
      return this.check(_lt(value, params));
    },
    lte(value, params) {
      return this.check(_lte(value, params));
    },
    max(value, params) {
      return this.check(_lte(value, params));
    },
    int(params) {
      return this.check(int(params));
    },
    safe(params) {
      return this.check(int(params));
    },
    positive(params) {
      return this.check(_gt(0, params));
    },
    nonnegative(params) {
      return this.check(_gte(0, params));
    },
    negative(params) {
      return this.check(_lt(0, params));
    },
    nonpositive(params) {
      return this.check(_lte(0, params));
    },
    multipleOf(value, params) {
      return this.check(_multipleOf(value, params));
    },
    step(value, params) {
      return this.check(_multipleOf(value, params));
    },
    finite() {
      return this;
    }
  });
  const bag = inst._zod.bag;
  inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
  inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
  inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? 0.5);
  inst.isFinite = true;
  inst.format = bag.format ?? null;
});
function number2(params) {
  return _number(ZodNumber, params);
}
var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodNumber.init(inst, def);
});
function int(params) {
  return _int(ZodNumberFormat, params);
}
var ZodBoolean = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean2(params) {
  return _boolean(ZodBoolean, params);
}
var ZodNull = /* @__PURE__ */ $constructor("ZodNull", (inst, def) => {
  $ZodNull.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nullProcessor(inst, ctx, json, params);
});
function _null3(params) {
  return _null2(ZodNull, params);
}
var ZodUnknown = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
});
function unknown() {
  return _unknown(ZodUnknown);
}
var ZodNever = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
  return _never(ZodNever, params);
}
var ZodArray = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
  inst.element = def.element;
  _installLazyMethods(inst, "ZodArray", {
    min(n, params) {
      return this.check(_minLength(n, params));
    },
    nonempty(params) {
      return this.check(_minLength(1, params));
    },
    max(n, params) {
      return this.check(_maxLength(n, params));
    },
    length(n, params) {
      return this.check(_length(n, params));
    },
    unwrap() {
      return this.element;
    }
  });
});
function array(element, params) {
  return _array(ZodArray, element, params);
}
var ZodObject = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
  $ZodObjectJIT.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
  defineLazy(inst, "shape", () => {
    return def.shape;
  });
  _installLazyMethods(inst, "ZodObject", {
    keyof() {
      return _enum(Object.keys(this._zod.def.shape));
    },
    catchall(catchall) {
      return this.clone({ ...this._zod.def, catchall });
    },
    passthrough() {
      return this.clone({ ...this._zod.def, catchall: unknown() });
    },
    loose() {
      return this.clone({ ...this._zod.def, catchall: unknown() });
    },
    strict() {
      return this.clone({ ...this._zod.def, catchall: never() });
    },
    strip() {
      return this.clone({ ...this._zod.def, catchall: undefined });
    },
    extend(incoming) {
      return extend(this, incoming);
    },
    safeExtend(incoming) {
      return safeExtend(this, incoming);
    },
    merge(other) {
      return merge(this, other);
    },
    pick(mask) {
      return pick(this, mask);
    },
    omit(mask) {
      return omit(this, mask);
    },
    partial(...args) {
      return partial(ZodOptional, this, args[0]);
    },
    required(...args) {
      return required(ZodNonOptional, this, args[0]);
    }
  });
});
function object(shape, params) {
  const def = {
    type: "object",
    shape: shape ?? {},
    ...normalizeParams(params)
  };
  return new ZodObject(def);
}
var ZodUnion = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
  inst.options = def.options;
});
function union(options, params) {
  return new ZodUnion({
    type: "union",
    options,
    ...normalizeParams(params)
  });
}
var ZodIntersection = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
  $ZodIntersection.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
  return new ZodIntersection({
    type: "intersection",
    left,
    right
  });
}
var ZodRecord = /* @__PURE__ */ $constructor("ZodRecord", (inst, def) => {
  $ZodRecord.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params);
  inst.keyType = def.keyType;
  inst.valueType = def.valueType;
});
function record(keyType, valueType, params) {
  if (!valueType || !valueType._zod) {
    return new ZodRecord({
      type: "record",
      keyType: string2(),
      valueType: keyType,
      ...normalizeParams(valueType)
    });
  }
  return new ZodRecord({
    type: "record",
    keyType,
    valueType,
    ...normalizeParams(params)
  });
}
var ZodEnum = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
  inst.enum = def.entries;
  inst.options = Object.values(def.entries);
  const keys = new Set(Object.keys(def.entries));
  inst.extract = (values, params) => {
    const newEntries = {};
    for (const value of values) {
      if (keys.has(value)) {
        newEntries[value] = def.entries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...normalizeParams(params),
      entries: newEntries
    });
  };
  inst.exclude = (values, params) => {
    const newEntries = { ...def.entries };
    for (const value of values) {
      if (keys.has(value)) {
        delete newEntries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...normalizeParams(params),
      entries: newEntries
    });
  };
});
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum({
    type: "enum",
    entries,
    ...normalizeParams(params)
  });
}
var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
  $ZodTransform.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
  inst._zod.parse = (payload, _ctx) => {
    if (_ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = inst);
        payload.issues.push(issue(_issue));
      }
    };
    const output = def.transform(payload.value, payload);
    if (output instanceof Promise) {
      return output.then((output) => {
        payload.value = output;
        payload.fallback = true;
        return payload;
      });
    }
    payload.value = output;
    payload.fallback = true;
    return payload;
  };
});
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
var ZodOptional = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
  return new ZodOptional({
    type: "optional",
    innerType
  });
}
var ZodExactOptional = /* @__PURE__ */ $constructor("ZodExactOptional", (inst, def) => {
  $ZodExactOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
  return new ZodExactOptional({
    type: "optional",
    innerType
  });
}
var ZodNullable = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
  return new ZodNullable({
    type: "nullable",
    innerType
  });
}
var ZodDefault = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
  return new ZodDefault({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
    }
  });
}
var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
  $ZodPrefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
    }
  });
}
var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
  $ZodNonOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...normalizeParams(params)
  });
}
var ZodCatch = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
  return new ZodCatch({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : () => catchValue
  });
}
var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
  inst.in = def.in;
  inst.out = def.out;
});
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
  });
}
var ZodReadonly = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
  $ZodReadonly.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
  return new ZodReadonly({
    type: "readonly",
    innerType
  });
}
var ZodLazy = /* @__PURE__ */ $constructor("ZodLazy", (inst, def) => {
  $ZodLazy.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => lazyProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.getter();
});
function lazy(getter) {
  return new ZodLazy({
    type: "lazy",
    getter
  });
}
var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
  return _superRefine(fn, params);
}
function json(params) {
  const jsonSchema = lazy(() => {
    return union([string2(params), number2(), boolean2(), _null3(), array(jsonSchema), record(string2(), jsonSchema)]);
  });
  return jsonSchema;
}
// ../node_modules/@hatch/space-sdk/dist/server-contract.js
var ACTION_BRAND = "@hatch/space-sdk/action/v1";
var LEGACY_ACTION_BRAND = Symbol.for("@hatch/space-sdk/action");
function createDefineAction() {
  return function defineAction(spec) {
    return {
      __brand: ACTION_BRAND,
      request: spec.request,
      response: spec.response,
      ...spec.description !== undefined ? { description: spec.description } : {},
      ...spec.privileged !== undefined ? { privileged: spec.privileged } : {},
      handler: spec.handler
    };
  };
}
// ../node_modules/drizzle-orm/entity.js
var entityKind = Symbol.for("drizzle:entityKind");
var hasOwnEntityKind = Symbol.for("drizzle:hasOwnEntityKind");
function is(value, type) {
  if (!value || typeof value !== "object") {
    return false;
  }
  if (value instanceof type) {
    return true;
  }
  if (!Object.prototype.hasOwnProperty.call(type, entityKind)) {
    throw new Error(`Class "${type.name ?? "<unknown>"}" doesn't look like a Drizzle entity. If this is incorrect and the class is provided by Drizzle, please report this as a bug.`);
  }
  let cls = Object.getPrototypeOf(value).constructor;
  if (cls) {
    while (cls) {
      if (entityKind in cls && cls[entityKind] === type[entityKind]) {
        return true;
      }
      cls = Object.getPrototypeOf(cls);
    }
  }
  return false;
}

// ../node_modules/drizzle-orm/column.js
class Column {
  constructor(table, config) {
    this.table = table;
    this.config = config;
    this.name = config.name;
    this.keyAsName = config.keyAsName;
    this.notNull = config.notNull;
    this.default = config.default;
    this.defaultFn = config.defaultFn;
    this.onUpdateFn = config.onUpdateFn;
    this.hasDefault = config.hasDefault;
    this.primary = config.primaryKey;
    this.isUnique = config.isUnique;
    this.uniqueName = config.uniqueName;
    this.uniqueType = config.uniqueType;
    this.dataType = config.dataType;
    this.columnType = config.columnType;
    this.generated = config.generated;
    this.generatedIdentity = config.generatedIdentity;
  }
  static [entityKind] = "Column";
  name;
  keyAsName;
  primary;
  notNull;
  default;
  defaultFn;
  onUpdateFn;
  hasDefault;
  isUnique;
  uniqueName;
  uniqueType;
  dataType;
  columnType;
  enumValues = undefined;
  generated = undefined;
  generatedIdentity = undefined;
  config;
  mapFromDriverValue(value) {
    return value;
  }
  mapToDriverValue(value) {
    return value;
  }
  shouldDisableInsert() {
    return this.config.generated !== undefined && this.config.generated.type !== "byDefault";
  }
}

// ../node_modules/drizzle-orm/column-builder.js
class ColumnBuilder {
  static [entityKind] = "ColumnBuilder";
  config;
  constructor(name, dataType, columnType) {
    this.config = {
      name,
      keyAsName: name === "",
      notNull: false,
      default: undefined,
      hasDefault: false,
      primaryKey: false,
      isUnique: false,
      uniqueName: undefined,
      uniqueType: undefined,
      dataType,
      columnType,
      generated: undefined
    };
  }
  $type() {
    return this;
  }
  notNull() {
    this.config.notNull = true;
    return this;
  }
  default(value) {
    this.config.default = value;
    this.config.hasDefault = true;
    return this;
  }
  $defaultFn(fn) {
    this.config.defaultFn = fn;
    this.config.hasDefault = true;
    return this;
  }
  $default = this.$defaultFn;
  $onUpdateFn(fn) {
    this.config.onUpdateFn = fn;
    this.config.hasDefault = true;
    return this;
  }
  $onUpdate = this.$onUpdateFn;
  primaryKey() {
    this.config.primaryKey = true;
    this.config.notNull = true;
    return this;
  }
  setName(name) {
    if (this.config.name !== "")
      return;
    this.config.name = name;
  }
}

// ../node_modules/drizzle-orm/table.utils.js
var TableName = Symbol.for("drizzle:Name");

// ../node_modules/drizzle-orm/tracing-utils.js
function iife(fn, ...args) {
  return fn(...args);
}

// ../node_modules/drizzle-orm/pg-core/columns/enum.js
var isPgEnumSym = Symbol.for("drizzle:isPgEnum");
function isPgEnum(obj) {
  return !!obj && typeof obj === "function" && isPgEnumSym in obj && obj[isPgEnumSym] === true;
}

// ../node_modules/drizzle-orm/subquery.js
class Subquery {
  static [entityKind] = "Subquery";
  constructor(sql, fields, alias, isWith = false, usedTables = []) {
    this._ = {
      brand: "Subquery",
      sql,
      selectedFields: fields,
      alias,
      isWith,
      usedTables
    };
  }
}

// ../node_modules/drizzle-orm/version.js
var version2 = "0.45.2";

// ../node_modules/drizzle-orm/tracing.js
var otel;
var rawTracer;
var tracer = {
  startActiveSpan(name, fn) {
    if (!otel) {
      return fn();
    }
    if (!rawTracer) {
      rawTracer = otel.trace.getTracer("drizzle-orm", version2);
    }
    return iife((otel2, rawTracer2) => rawTracer2.startActiveSpan(name, (span) => {
      try {
        return fn(span);
      } catch (e) {
        span.setStatus({
          code: otel2.SpanStatusCode.ERROR,
          message: e instanceof Error ? e.message : "Unknown error"
        });
        throw e;
      } finally {
        span.end();
      }
    }), otel, rawTracer);
  }
};

// ../node_modules/drizzle-orm/view-common.js
var ViewBaseConfig = Symbol.for("drizzle:ViewBaseConfig");

// ../node_modules/drizzle-orm/table.js
var Schema = Symbol.for("drizzle:Schema");
var Columns = Symbol.for("drizzle:Columns");
var ExtraConfigColumns = Symbol.for("drizzle:ExtraConfigColumns");
var OriginalName = Symbol.for("drizzle:OriginalName");
var BaseName = Symbol.for("drizzle:BaseName");
var IsAlias = Symbol.for("drizzle:IsAlias");
var ExtraConfigBuilder = Symbol.for("drizzle:ExtraConfigBuilder");
var IsDrizzleTable = Symbol.for("drizzle:IsDrizzleTable");

class Table {
  static [entityKind] = "Table";
  static Symbol = {
    Name: TableName,
    Schema,
    OriginalName,
    Columns,
    ExtraConfigColumns,
    BaseName,
    IsAlias,
    ExtraConfigBuilder
  };
  [TableName];
  [OriginalName];
  [Schema];
  [Columns];
  [ExtraConfigColumns];
  [BaseName];
  [IsAlias] = false;
  [IsDrizzleTable] = true;
  [ExtraConfigBuilder] = undefined;
  constructor(name, schema, baseName) {
    this[TableName] = this[OriginalName] = name;
    this[Schema] = schema;
    this[BaseName] = baseName;
  }
}

// ../node_modules/drizzle-orm/sql/sql.js
function isSQLWrapper(value) {
  return value !== null && value !== undefined && typeof value.getSQL === "function";
}
function mergeQueries(queries) {
  const result = { sql: "", params: [] };
  for (const query of queries) {
    result.sql += query.sql;
    result.params.push(...query.params);
    if (query.typings?.length) {
      if (!result.typings) {
        result.typings = [];
      }
      result.typings.push(...query.typings);
    }
  }
  return result;
}

class StringChunk {
  static [entityKind] = "StringChunk";
  value;
  constructor(value) {
    this.value = Array.isArray(value) ? value : [value];
  }
  getSQL() {
    return new SQL([this]);
  }
}

class SQL {
  constructor(queryChunks) {
    this.queryChunks = queryChunks;
    for (const chunk of queryChunks) {
      if (is(chunk, Table)) {
        const schemaName = chunk[Table.Symbol.Schema];
        this.usedTables.push(schemaName === undefined ? chunk[Table.Symbol.Name] : schemaName + "." + chunk[Table.Symbol.Name]);
      }
    }
  }
  static [entityKind] = "SQL";
  decoder = noopDecoder;
  shouldInlineParams = false;
  usedTables = [];
  append(query) {
    this.queryChunks.push(...query.queryChunks);
    return this;
  }
  toQuery(config) {
    return tracer.startActiveSpan("drizzle.buildSQL", (span) => {
      const query = this.buildQueryFromSourceParams(this.queryChunks, config);
      span?.setAttributes({
        "drizzle.query.text": query.sql,
        "drizzle.query.params": JSON.stringify(query.params)
      });
      return query;
    });
  }
  buildQueryFromSourceParams(chunks, _config) {
    const config = Object.assign({}, _config, {
      inlineParams: _config.inlineParams || this.shouldInlineParams,
      paramStartIndex: _config.paramStartIndex || { value: 0 }
    });
    const {
      casing,
      escapeName,
      escapeParam,
      prepareTyping,
      inlineParams,
      paramStartIndex
    } = config;
    return mergeQueries(chunks.map((chunk) => {
      if (is(chunk, StringChunk)) {
        return { sql: chunk.value.join(""), params: [] };
      }
      if (is(chunk, Name)) {
        return { sql: escapeName(chunk.value), params: [] };
      }
      if (chunk === undefined) {
        return { sql: "", params: [] };
      }
      if (Array.isArray(chunk)) {
        const result = [new StringChunk("(")];
        for (const [i, p] of chunk.entries()) {
          result.push(p);
          if (i < chunk.length - 1) {
            result.push(new StringChunk(", "));
          }
        }
        result.push(new StringChunk(")"));
        return this.buildQueryFromSourceParams(result, config);
      }
      if (is(chunk, SQL)) {
        return this.buildQueryFromSourceParams(chunk.queryChunks, {
          ...config,
          inlineParams: inlineParams || chunk.shouldInlineParams
        });
      }
      if (is(chunk, Table)) {
        const schemaName = chunk[Table.Symbol.Schema];
        const tableName = chunk[Table.Symbol.Name];
        return {
          sql: schemaName === undefined || chunk[IsAlias] ? escapeName(tableName) : escapeName(schemaName) + "." + escapeName(tableName),
          params: []
        };
      }
      if (is(chunk, Column)) {
        const columnName = casing.getColumnCasing(chunk);
        if (_config.invokeSource === "indexes") {
          return { sql: escapeName(columnName), params: [] };
        }
        const schemaName = chunk.table[Table.Symbol.Schema];
        return {
          sql: chunk.table[IsAlias] || schemaName === undefined ? escapeName(chunk.table[Table.Symbol.Name]) + "." + escapeName(columnName) : escapeName(schemaName) + "." + escapeName(chunk.table[Table.Symbol.Name]) + "." + escapeName(columnName),
          params: []
        };
      }
      if (is(chunk, View)) {
        const schemaName = chunk[ViewBaseConfig].schema;
        const viewName = chunk[ViewBaseConfig].name;
        return {
          sql: schemaName === undefined || chunk[ViewBaseConfig].isAlias ? escapeName(viewName) : escapeName(schemaName) + "." + escapeName(viewName),
          params: []
        };
      }
      if (is(chunk, Param)) {
        if (is(chunk.value, Placeholder)) {
          return { sql: escapeParam(paramStartIndex.value++, chunk), params: [chunk], typings: ["none"] };
        }
        const mappedValue = chunk.value === null ? null : chunk.encoder.mapToDriverValue(chunk.value);
        if (is(mappedValue, SQL)) {
          return this.buildQueryFromSourceParams([mappedValue], config);
        }
        if (inlineParams) {
          return { sql: this.mapInlineParam(mappedValue, config), params: [] };
        }
        let typings = ["none"];
        if (prepareTyping) {
          typings = [prepareTyping(chunk.encoder)];
        }
        return { sql: escapeParam(paramStartIndex.value++, mappedValue), params: [mappedValue], typings };
      }
      if (is(chunk, Placeholder)) {
        return { sql: escapeParam(paramStartIndex.value++, chunk), params: [chunk], typings: ["none"] };
      }
      if (is(chunk, SQL.Aliased) && chunk.fieldAlias !== undefined) {
        return { sql: escapeName(chunk.fieldAlias), params: [] };
      }
      if (is(chunk, Subquery)) {
        if (chunk._.isWith) {
          return { sql: escapeName(chunk._.alias), params: [] };
        }
        return this.buildQueryFromSourceParams([
          new StringChunk("("),
          chunk._.sql,
          new StringChunk(") "),
          new Name(chunk._.alias)
        ], config);
      }
      if (isPgEnum(chunk)) {
        if (chunk.schema) {
          return { sql: escapeName(chunk.schema) + "." + escapeName(chunk.enumName), params: [] };
        }
        return { sql: escapeName(chunk.enumName), params: [] };
      }
      if (isSQLWrapper(chunk)) {
        if (chunk.shouldOmitSQLParens?.()) {
          return this.buildQueryFromSourceParams([chunk.getSQL()], config);
        }
        return this.buildQueryFromSourceParams([
          new StringChunk("("),
          chunk.getSQL(),
          new StringChunk(")")
        ], config);
      }
      if (inlineParams) {
        return { sql: this.mapInlineParam(chunk, config), params: [] };
      }
      return { sql: escapeParam(paramStartIndex.value++, chunk), params: [chunk], typings: ["none"] };
    }));
  }
  mapInlineParam(chunk, { escapeString }) {
    if (chunk === null) {
      return "null";
    }
    if (typeof chunk === "number" || typeof chunk === "boolean") {
      return chunk.toString();
    }
    if (typeof chunk === "string") {
      return escapeString(chunk);
    }
    if (typeof chunk === "object") {
      const mappedValueAsString = chunk.toString();
      if (mappedValueAsString === "[object Object]") {
        return escapeString(JSON.stringify(chunk));
      }
      return escapeString(mappedValueAsString);
    }
    throw new Error("Unexpected param value: " + chunk);
  }
  getSQL() {
    return this;
  }
  as(alias) {
    if (alias === undefined) {
      return this;
    }
    return new SQL.Aliased(this, alias);
  }
  mapWith(decoder) {
    this.decoder = typeof decoder === "function" ? { mapFromDriverValue: decoder } : decoder;
    return this;
  }
  inlineParams() {
    this.shouldInlineParams = true;
    return this;
  }
  if(condition) {
    return condition ? this : undefined;
  }
}

class Name {
  constructor(value) {
    this.value = value;
  }
  static [entityKind] = "Name";
  brand;
  getSQL() {
    return new SQL([this]);
  }
}
function isDriverValueEncoder(value) {
  return typeof value === "object" && value !== null && "mapToDriverValue" in value && typeof value.mapToDriverValue === "function";
}
var noopDecoder = {
  mapFromDriverValue: (value) => value
};
var noopEncoder = {
  mapToDriverValue: (value) => value
};
var noopMapper = {
  ...noopDecoder,
  ...noopEncoder
};

class Param {
  constructor(value, encoder = noopEncoder) {
    this.value = value;
    this.encoder = encoder;
  }
  static [entityKind] = "Param";
  brand;
  getSQL() {
    return new SQL([this]);
  }
}
function sql(strings, ...params) {
  const queryChunks = [];
  if (params.length > 0 || strings.length > 0 && strings[0] !== "") {
    queryChunks.push(new StringChunk(strings[0]));
  }
  for (const [paramIndex, param2] of params.entries()) {
    queryChunks.push(param2, new StringChunk(strings[paramIndex + 1]));
  }
  return new SQL(queryChunks);
}
((sql2) => {
  function empty() {
    return new SQL([]);
  }
  sql2.empty = empty;
  function fromList(list) {
    return new SQL(list);
  }
  sql2.fromList = fromList;
  function raw(str) {
    return new SQL([new StringChunk(str)]);
  }
  sql2.raw = raw;
  function join(chunks, separator) {
    const result = [];
    for (const [i, chunk] of chunks.entries()) {
      if (i > 0 && separator !== undefined) {
        result.push(separator);
      }
      result.push(chunk);
    }
    return new SQL(result);
  }
  sql2.join = join;
  function identifier(value) {
    return new Name(value);
  }
  sql2.identifier = identifier;
  function placeholder2(name2) {
    return new Placeholder(name2);
  }
  sql2.placeholder = placeholder2;
  function param2(value, encoder) {
    return new Param(value, encoder);
  }
  sql2.param = param2;
})(sql || (sql = {}));
((SQL2) => {

  class Aliased {
    constructor(sql2, fieldAlias) {
      this.sql = sql2;
      this.fieldAlias = fieldAlias;
    }
    static [entityKind] = "SQL.Aliased";
    isSelectionField = false;
    getSQL() {
      return this.sql;
    }
    clone() {
      return new Aliased(this.sql, this.fieldAlias);
    }
  }
  SQL2.Aliased = Aliased;
})(SQL || (SQL = {}));

class Placeholder {
  constructor(name2) {
    this.name = name2;
  }
  static [entityKind] = "Placeholder";
  getSQL() {
    return new SQL([this]);
  }
}
var IsDrizzleView = Symbol.for("drizzle:IsDrizzleView");

class View {
  static [entityKind] = "View";
  [ViewBaseConfig];
  [IsDrizzleView] = true;
  constructor({ name: name2, schema, selectedFields, query }) {
    this[ViewBaseConfig] = {
      name: name2,
      originalName: name2,
      schema,
      selectedFields,
      query,
      isExisting: !query,
      isAlias: false
    };
  }
  getSQL() {
    return new SQL([this]);
  }
}
Column.prototype.getSQL = function() {
  return new SQL([this]);
};
Table.prototype.getSQL = function() {
  return new SQL([this]);
};
Subquery.prototype.getSQL = function() {
  return new SQL([this]);
};

// ../node_modules/drizzle-orm/utils.js
function getColumnNameAndConfig(a, b) {
  return {
    name: typeof a === "string" && a.length > 0 ? a : "",
    config: typeof a === "object" ? a : b
  };
}
var textDecoder = typeof TextDecoder === "undefined" ? null : new TextDecoder;

// ../node_modules/drizzle-orm/sql/expressions/conditions.js
function bindIfParam(value, column) {
  if (isDriverValueEncoder(column) && !isSQLWrapper(value) && !is(value, Param) && !is(value, Placeholder) && !is(value, Column) && !is(value, Table) && !is(value, View)) {
    return new Param(value, column);
  }
  return value;
}
var eq = (left, right) => {
  return sql`${left} = ${bindIfParam(right, left)}`;
};
function and(...unfilteredConditions) {
  const conditions = unfilteredConditions.filter((c) => c !== undefined);
  if (conditions.length === 0) {
    return;
  }
  if (conditions.length === 1) {
    return new SQL(conditions);
  }
  return new SQL([
    new StringChunk("("),
    sql.join(conditions, new StringChunk(" and ")),
    new StringChunk(")")
  ]);
}
function or(...unfilteredConditions) {
  const conditions = unfilteredConditions.filter((c) => c !== undefined);
  if (conditions.length === 0) {
    return;
  }
  if (conditions.length === 1) {
    return new SQL(conditions);
  }
  return new SQL([
    new StringChunk("("),
    sql.join(conditions, new StringChunk(" or ")),
    new StringChunk(")")
  ]);
}
function inArray(column, values) {
  if (Array.isArray(values)) {
    if (values.length === 0) {
      return sql`false`;
    }
    return sql`${column} in ${values.map((v) => bindIfParam(v, column))}`;
  }
  return sql`${column} in ${bindIfParam(values, column)}`;
}
function isNull(value) {
  return sql`${value} is null`;
}
function like(column, value) {
  return sql`${column} like ${value}`;
}

// ../node_modules/drizzle-orm/sql/expressions/select.js
function asc(column) {
  return sql`${column} asc`;
}
function desc(column) {
  return sql`${column} desc`;
}
// ../node_modules/@hatch/space-sdk/dist/saved_product_lists.js
var SAVED_PRODUCT_LISTS_OWNER_ONLY_CODE = "saved_product_lists_owner_only";
var SAVED_PRODUCT_LISTS_UNAVAILABLE_BRAND = "@hatch/space-sdk/SavedProductListsUnavailableError/v1";

class SavedProductListsUnavailableError extends Error {
  __brand = SAVED_PRODUCT_LISTS_UNAVAILABLE_BRAND;
  code = SAVED_PRODUCT_LISTS_OWNER_ONLY_CODE;
  constructor(message = "Live saved products are available only to the Space owner", options) {
    super(message, options);
    this.name = "SavedProductListsUnavailableError";
  }
  static is(value) {
    if (value instanceof SavedProductListsUnavailableError)
      return true;
    return typeof value === "object" && value !== null && value.__brand === SAVED_PRODUCT_LISTS_UNAVAILABLE_BRAND;
  }
}
var CHECKED_FIELDS = ["name", "price", "sale_price", "currency"];
function sameSave(a, b) {
  return a.product.citation_id !== undefined && a.product.citation_id === b.product.citation_id && a.product.url === b.product.url && a.savedAt !== null && a.savedAt === b.savedAt;
}
function mergeSavedProductListsCache(previous, next) {
  if (!previous)
    return next;
  return {
    lists: next.lists.map((list) => {
      const earlier = previous.lists.find((candidate) => candidate.list === list.list);
      if (!earlier)
        return list;
      return {
        ...list,
        items: list.items.map((item) => {
          if (item.product.type !== "catalog" || item.price !== "saved" && item.price !== "refreshing") {
            return item;
          }
          const checked = earlier.items.find((candidate) => (candidate.price === "current" || candidate.price === "cached") && sameSave(candidate, item));
          if (!checked)
            return item;
          const product = { ...item.product };
          for (const field of CHECKED_FIELDS) {
            if (checked.product[field] === undefined)
              delete product[field];
            else
              product[field] = checked.product[field];
          }
          return { ...item, product, price: "cached" };
        })
      };
    })
  };
}

// ../node_modules/@hatch/space-sdk/dist/saved_products_action.js
var MAX_LISTS = 20;
var MAX_LIST_NAME_BYTES = 256;
var CACHE_TABLE = "hatch_saved_products";
var IMAGE_KEY = /^saved-products\/[0-9a-f]{64}\.img$/;
var IMAGE_CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
var MAX_COMMIT_ATTEMPTS = 5;
var displayMessage = string2().refine((message) => message.trim().length > 0);
var savedProductsMessagesSchema = object({
  currentPrice: displayMessage,
  lastCheckedPrice: displayMessage,
  savedPrice: displayMessage,
  snapshotNotice: displayMessage,
  unavailableNotice: displayMessage,
  ownerSharedCopyNotice: displayMessage
});
var ENGLISH_MESSAGES = {
  currentPrice: "Current price",
  lastCheckedPrice: "Last checked price",
  savedPrice: "Saved price",
  snapshotNotice: "These are the saved products from the owner's last visit; prices may have changed since.",
  unavailableNotice: "Saved products aren't available in this copy.",
  ownerSharedCopyNotice: "This is your shared copy. Open the original Space in Muse to see live saved products."
};
var SAVED_PRODUCTS_REQUEST_SCHEMA = object({}).strict();
var PRODUCT_SCHEMA = object({
  type: _enum(["catalog", "marketplace", "browser"]),
  url: string2(),
  name: string2(),
  image_url: string2().nullable().optional(),
  citation_id: string2().optional(),
  product_id: string2().optional(),
  provider: string2().optional(),
  retailer_name: string2().optional(),
  brand: string2().optional(),
  price: string2().optional(),
  sale_price: string2().optional(),
  currency: string2().optional()
}).catchall(json());
var SAVED_PRODUCTS_RESPONSE_SCHEMA = object({
  lists: array(object({
    list: string2(),
    missing: boolean2(),
    items: array(object({
      product: PRODUCT_SCHEMA,
      image: string2().nullable(),
      priceLabel: string2().nullable()
    }))
  })),
  snapshotAt: string2().nullable(),
  notice: string2().nullable()
});
function savedProductsActionFor() {
  const defineAction = createDefineAction();
  return function savedProductsAction(options) {
    const configured = options?.messages;
    const messages = configured === "en" ? ENGLISH_MESSAGES : authoredMessages(configured);
    const selection = selectionOf(options);
    return defineAction({
      request: SAVED_PRODUCTS_REQUEST_SCHEMA,
      response: SAVED_PRODUCTS_RESPONSE_SCHEMA,
      description: "Returns the owner's saved product lists for this page: live for the owner, and the owner's last saved copy for anyone else.",
      handler: (ctx) => readSavedProducts(ctx, selection, messages)
    });
  };
}
function authoredMessages(configured) {
  const result = savedProductsMessagesSchema.safeParse(configured);
  if (!result.success) {
    throw new TypeError(`savedProductsAction requires messages: "en" for an English Space or all six display messages in the Space's language`);
  }
  return result.data;
}
function selectionOf(options) {
  if (options.lists === undefined)
    return { key: "declared", lists: [] };
  const lists = [...options.lists];
  if (lists.length === 0 || lists.length > MAX_LISTS) {
    throw new TypeError("savedProductsAction takes 1 to 20 list names");
  }
  const encoder = new TextEncoder;
  for (const name of lists) {
    if (typeof name !== "string" || name.length === 0 || encoder.encode(name).length > MAX_LIST_NAME_BYTES) {
      throw new TypeError("savedProductsAction takes list names of 1 to 256 UTF-8 bytes");
    }
  }
  if (new Set(lists).size !== lists.length) {
    throw new TypeError("savedProductsAction takes unique list names");
  }
  return { key: `lists:${JSON.stringify(lists)}`, lists };
}
async function readSavedProducts(ctx, selection, messages) {
  const startedMs = Date.now();
  let live;
  try {
    live = await ctx.tool.saved_product_lists(selection.lists);
  } catch (error) {
    if (!SavedProductListsUnavailableError.is(error))
      throw error;
    return savedCopy(ctx, selection, messages);
  }
  const lists = await commitLiveRead(ctx, selection, live, startedMs);
  return {
    lists: await publicLists(ctx, lists, { live: true, messages }),
    snapshotAt: null,
    notice: null
  };
}
async function savedCopy(ctx, selection, messages) {
  const ownerCopy = ctx.viewer?.source === "cloudflare" && ctx.viewer.isOwner === true;
  const unavailable = { lists: [], snapshotAt: null, notice: ownerCopy ? messages.ownerSharedCopyNotice : messages.unavailableNotice };
  const declared = ctx.savedProductLists;
  const names = selection.lists.length === 0 ? declared : selection.lists;
  if (declared === undefined || names === undefined || names.some((name) => !declared.includes(name))) {
    return unavailable;
  }
  const db = ctx.db();
  const row = await cacheTableExists(db) ? await readRow(db, selection) : null;
  if (row === null)
    return unavailable;
  const saved = new Map(row.lists.lists.map((list) => [list.list, list]));
  const lists = names.flatMap((name) => saved.get(name) ?? []);
  if (lists.length === 0)
    return unavailable;
  return {
    lists: await publicLists(ctx, { lists }, { live: false, messages }),
    snapshotAt: row.readAt,
    notice: ownerCopy ? messages.ownerSharedCopyNotice : messages.snapshotNotice
  };
}
async function commitLiveRead(ctx, selection, live, startedMs) {
  const db = ctx.db();
  await db.run(sql`CREATE TABLE IF NOT EXISTS hatch_saved_products (
      selection TEXT PRIMARY KEY NOT NULL,
      revision INTEGER NOT NULL,
      started_ms INTEGER NOT NULL,
      read_at TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      lists TEXT NOT NULL
    )`);
  const readAt = new Date().toISOString();
  const fresh = withoutPhotoUrls(live);
  for (let attempt = 0;attempt < MAX_COMMIT_ATTEMPTS; attempt += 1) {
    const row = await readRow(db, selection);
    if (row !== null && row.startedMs > startedMs)
      return row.lists;
    const merged = mergeSavedProductListsCache(row?.lists, fresh);
    const fingerprint = await fingerprintOf(merged);
    const body = JSON.stringify(merged);
    const committed = row === null ? await db.all(sql`INSERT INTO hatch_saved_products (selection, revision, started_ms, read_at, fingerprint, lists)
              VALUES (${selection.key}, 1, ${startedMs}, ${readAt}, ${fingerprint}, ${body})
              ON CONFLICT(selection) DO NOTHING RETURNING revision`) : await db.all(sql`UPDATE hatch_saved_products
              SET revision = revision + 1, started_ms = ${startedMs}, read_at = ${readAt},
                fingerprint = ${fingerprint}, lists = ${body}
              WHERE selection = ${selection.key} AND revision = ${row.revision} RETURNING revision`);
    if (committed.length === 0)
      continue;
    if (row?.fingerprint !== fingerprint)
      ctx.invalidateQueries();
    return merged;
  }
  throw new Error("the saved products cache kept changing during this read; try again");
}
async function cacheTableExists(db) {
  const rows = await db.all(sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${CACHE_TABLE}`);
  return rows.length > 0;
}
var STORED_ITEM = object({
  product: PRODUCT_SCHEMA,
  image: _null3(),
  imageKey: string2().regex(IMAGE_KEY).nullable(),
  imageVersion: string2().min(1).nullable(),
  savedAt: string2().nullable(),
  price: _enum(["current", "saved", "refreshing", "cached"])
});
var STORED_LISTS = object({
  lists: array(object({ list: string2(), missing: boolean2(), items: array(STORED_ITEM) }))
});
var STORED_ROW = object({
  revision: number2().int(),
  started_ms: number2().int(),
  read_at: string2(),
  fingerprint: string2(),
  lists: string2()
});
async function readRow(db, selection) {
  const rows = await db.all(sql`SELECT revision, started_ms, read_at, fingerprint, lists FROM hatch_saved_products
      WHERE selection = ${selection.key}`);
  if (rows.length === 0)
    return null;
  const row = STORED_ROW.safeParse(rows[0]);
  let lists;
  try {
    lists = row.success ? JSON.parse(row.data.lists) : undefined;
  } catch {
    lists = undefined;
  }
  const parsed = STORED_LISTS.safeParse(lists);
  if (!row.success || !parsed.success) {
    throw new Error("the saved products cache in this Space's database is unreadable");
  }
  return {
    revision: row.data.revision,
    startedMs: row.data.started_ms,
    readAt: row.data.read_at,
    fingerprint: row.data.fingerprint,
    lists: parsed.data
  };
}
function withoutPhotoUrls(lists) {
  return {
    lists: lists.lists.map((list) => ({
      ...list,
      items: list.items.map((item) => ({ ...item, image: null }))
    }))
  };
}
async function fingerprintOf(lists) {
  const shown = lists.lists.map((list) => ({
    list: list.list,
    missing: list.missing,
    items: list.items.map((item) => {
      const { image_url: _expiring, ...product } = item.product;
      return {
        product,
        imageKey: item.imageKey,
        imageVersion: item.imageVersion,
        savedAt: item.savedAt,
        price: item.price === "current" || item.price === "cached" ? "checked" : "saved"
      };
    })
  }));
  const bytes = new TextEncoder().encode(canonicalJson(shown));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function canonicalJson(value) {
  if (Array.isArray(value))
    return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).filter(([, field]) => field !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return `{${entries.map(([key, field]) => `${JSON.stringify(key)}:${canonicalJson(field)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
async function publicLists(ctx, lists, { live, messages }) {
  const photos = new Map;
  const photo = (item) => {
    const { imageKey: key, imageVersion: version } = item;
    if (key === null || version === null)
      return Promise.resolve(null);
    const cacheKey = `${key}
${version}`;
    let url = photos.get(cacheKey);
    if (url === undefined) {
      url = live ? versionedUrl(ctx, key, version) : storedPhotoUrl(ctx, key);
      photos.set(cacheKey, url);
    }
    return url;
  };
  return Promise.all(lists.lists.map(async (list) => ({
    list: list.list,
    missing: list.missing,
    items: await Promise.all(list.items.map(async (item) => ({
      product: item.product,
      image: await photo(item),
      priceLabel: priceLabel(item, live, messages)
    })))
  })));
}
async function storedPhotoUrl(ctx, key) {
  const stored = await ctx.blobs.head(key);
  if (stored === null || stored.key !== key || !IMAGE_CONTENT_TYPES.has(stored.contentType) || stored.size <= 0 || stored.etag.length === 0) {
    return null;
  }
  return versionedUrl(ctx, key, stored.etag);
}
async function versionedUrl(ctx, key, version) {
  const url = await ctx.blobs.getUrl(key);
  const hash = url.indexOf("#");
  const [base, fragment] = hash === -1 ? [url, ""] : [url.slice(0, hash), url.slice(hash)];
  return `${base}${base.includes("?") ? "&" : "?"}v=${encodeURIComponent(version)}${fragment}`;
}
function priceLabel(item, live, messages) {
  const { price, sale_price: sale } = item.product;
  if (!price && !sale)
    return null;
  switch (item.price) {
    case "current":
      return live ? messages.currentPrice : messages.lastCheckedPrice;
    case "cached":
      return messages.lastCheckedPrice;
    case "saved":
    case "refreshing":
      return messages.savedPrice;
  }
}

// ../node_modules/@hatch/space-sdk/dist/index.js
var defineAction = createDefineAction();
var savedProductsAction = savedProductsActionFor();

// ../node_modules/drizzle-orm/sqlite-core/foreign-keys.js
class ForeignKeyBuilder {
  static [entityKind] = "SQLiteForeignKeyBuilder";
  reference;
  _onUpdate;
  _onDelete;
  constructor(config, actions) {
    this.reference = () => {
      const { name, columns, foreignColumns } = config();
      return { name, columns, foreignTable: foreignColumns[0].table, foreignColumns };
    };
    if (actions) {
      this._onUpdate = actions.onUpdate;
      this._onDelete = actions.onDelete;
    }
  }
  onUpdate(action) {
    this._onUpdate = action;
    return this;
  }
  onDelete(action) {
    this._onDelete = action;
    return this;
  }
  build(table) {
    return new ForeignKey(table, this);
  }
}

class ForeignKey {
  constructor(table, builder) {
    this.table = table;
    this.reference = builder.reference;
    this.onUpdate = builder._onUpdate;
    this.onDelete = builder._onDelete;
  }
  static [entityKind] = "SQLiteForeignKey";
  reference;
  onUpdate;
  onDelete;
  getName() {
    const { name, columns, foreignColumns } = this.reference();
    const columnNames = columns.map((column) => column.name);
    const foreignColumnNames = foreignColumns.map((column) => column.name);
    const chunks = [
      this.table[TableName],
      ...columnNames,
      foreignColumns[0].table[TableName],
      ...foreignColumnNames
    ];
    return name ?? `${chunks.join("_")}_fk`;
  }
}

// ../node_modules/drizzle-orm/sqlite-core/unique-constraint.js
function uniqueKeyName(table, columns) {
  return `${table[TableName]}_${columns.join("_")}_unique`;
}

// ../node_modules/drizzle-orm/sqlite-core/columns/common.js
class SQLiteColumnBuilder extends ColumnBuilder {
  static [entityKind] = "SQLiteColumnBuilder";
  foreignKeyConfigs = [];
  references(ref, actions = {}) {
    this.foreignKeyConfigs.push({ ref, actions });
    return this;
  }
  unique(name) {
    this.config.isUnique = true;
    this.config.uniqueName = name;
    return this;
  }
  generatedAlwaysAs(as, config) {
    this.config.generated = {
      as,
      type: "always",
      mode: config?.mode ?? "virtual"
    };
    return this;
  }
  buildForeignKeys(column, table) {
    return this.foreignKeyConfigs.map(({ ref, actions }) => {
      return ((ref2, actions2) => {
        const builder = new ForeignKeyBuilder(() => {
          const foreignColumn = ref2();
          return { columns: [column], foreignColumns: [foreignColumn] };
        });
        if (actions2.onUpdate) {
          builder.onUpdate(actions2.onUpdate);
        }
        if (actions2.onDelete) {
          builder.onDelete(actions2.onDelete);
        }
        return builder.build(table);
      })(ref, actions);
    });
  }
}

class SQLiteColumn extends Column {
  constructor(table, config) {
    if (!config.uniqueName) {
      config.uniqueName = uniqueKeyName(table, [config.name]);
    }
    super(table, config);
    this.table = table;
  }
  static [entityKind] = "SQLiteColumn";
}

// ../node_modules/drizzle-orm/sqlite-core/columns/blob.js
class SQLiteBigIntBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBigIntBuilder";
  constructor(name) {
    super(name, "bigint", "SQLiteBigInt");
  }
  build(table) {
    return new SQLiteBigInt(table, this.config);
  }
}

class SQLiteBigInt extends SQLiteColumn {
  static [entityKind] = "SQLiteBigInt";
  getSQLType() {
    return "blob";
  }
  mapFromDriverValue(value) {
    if (typeof Buffer !== "undefined" && Buffer.from) {
      const buf = Buffer.isBuffer(value) ? value : value instanceof ArrayBuffer ? Buffer.from(value) : value.buffer ? Buffer.from(value.buffer, value.byteOffset, value.byteLength) : Buffer.from(value);
      return BigInt(buf.toString("utf8"));
    }
    return BigInt(textDecoder.decode(value));
  }
  mapToDriverValue(value) {
    return Buffer.from(value.toString());
  }
}

class SQLiteBlobJsonBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBlobJsonBuilder";
  constructor(name) {
    super(name, "json", "SQLiteBlobJson");
  }
  build(table) {
    return new SQLiteBlobJson(table, this.config);
  }
}

class SQLiteBlobJson extends SQLiteColumn {
  static [entityKind] = "SQLiteBlobJson";
  getSQLType() {
    return "blob";
  }
  mapFromDriverValue(value) {
    if (typeof Buffer !== "undefined" && Buffer.from) {
      const buf = Buffer.isBuffer(value) ? value : value instanceof ArrayBuffer ? Buffer.from(value) : value.buffer ? Buffer.from(value.buffer, value.byteOffset, value.byteLength) : Buffer.from(value);
      return JSON.parse(buf.toString("utf8"));
    }
    return JSON.parse(textDecoder.decode(value));
  }
  mapToDriverValue(value) {
    return Buffer.from(JSON.stringify(value));
  }
}

class SQLiteBlobBufferBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBlobBufferBuilder";
  constructor(name) {
    super(name, "buffer", "SQLiteBlobBuffer");
  }
  build(table) {
    return new SQLiteBlobBuffer(table, this.config);
  }
}

class SQLiteBlobBuffer extends SQLiteColumn {
  static [entityKind] = "SQLiteBlobBuffer";
  mapFromDriverValue(value) {
    if (Buffer.isBuffer(value)) {
      return value;
    }
    return Buffer.from(value);
  }
  getSQLType() {
    return "blob";
  }
}
function blob(a, b) {
  const { name, config } = getColumnNameAndConfig(a, b);
  if (config?.mode === "json") {
    return new SQLiteBlobJsonBuilder(name);
  }
  if (config?.mode === "bigint") {
    return new SQLiteBigIntBuilder(name);
  }
  return new SQLiteBlobBufferBuilder(name);
}

// ../node_modules/drizzle-orm/sqlite-core/columns/custom.js
class SQLiteCustomColumnBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteCustomColumnBuilder";
  constructor(name, fieldConfig, customTypeParams) {
    super(name, "custom", "SQLiteCustomColumn");
    this.config.fieldConfig = fieldConfig;
    this.config.customTypeParams = customTypeParams;
  }
  build(table) {
    return new SQLiteCustomColumn(table, this.config);
  }
}

class SQLiteCustomColumn extends SQLiteColumn {
  static [entityKind] = "SQLiteCustomColumn";
  sqlName;
  mapTo;
  mapFrom;
  constructor(table, config) {
    super(table, config);
    this.sqlName = config.customTypeParams.dataType(config.fieldConfig);
    this.mapTo = config.customTypeParams.toDriver;
    this.mapFrom = config.customTypeParams.fromDriver;
  }
  getSQLType() {
    return this.sqlName;
  }
  mapFromDriverValue(value) {
    return typeof this.mapFrom === "function" ? this.mapFrom(value) : value;
  }
  mapToDriverValue(value) {
    return typeof this.mapTo === "function" ? this.mapTo(value) : value;
  }
}
function customType(customTypeParams) {
  return (a, b) => {
    const { name, config } = getColumnNameAndConfig(a, b);
    return new SQLiteCustomColumnBuilder(name, config, customTypeParams);
  };
}

// ../node_modules/drizzle-orm/sqlite-core/columns/integer.js
class SQLiteBaseIntegerBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBaseIntegerBuilder";
  constructor(name, dataType, columnType) {
    super(name, dataType, columnType);
    this.config.autoIncrement = false;
  }
  primaryKey(config) {
    if (config?.autoIncrement) {
      this.config.autoIncrement = true;
    }
    this.config.hasDefault = true;
    return super.primaryKey();
  }
}

class SQLiteBaseInteger extends SQLiteColumn {
  static [entityKind] = "SQLiteBaseInteger";
  autoIncrement = this.config.autoIncrement;
  getSQLType() {
    return "integer";
  }
}

class SQLiteIntegerBuilder extends SQLiteBaseIntegerBuilder {
  static [entityKind] = "SQLiteIntegerBuilder";
  constructor(name) {
    super(name, "number", "SQLiteInteger");
  }
  build(table) {
    return new SQLiteInteger(table, this.config);
  }
}

class SQLiteInteger extends SQLiteBaseInteger {
  static [entityKind] = "SQLiteInteger";
}

class SQLiteTimestampBuilder extends SQLiteBaseIntegerBuilder {
  static [entityKind] = "SQLiteTimestampBuilder";
  constructor(name, mode) {
    super(name, "date", "SQLiteTimestamp");
    this.config.mode = mode;
  }
  defaultNow() {
    return this.default(sql`(cast((julianday('now') - 2440587.5)*86400000 as integer))`);
  }
  build(table) {
    return new SQLiteTimestamp(table, this.config);
  }
}

class SQLiteTimestamp extends SQLiteBaseInteger {
  static [entityKind] = "SQLiteTimestamp";
  mode = this.config.mode;
  mapFromDriverValue(value) {
    if (this.config.mode === "timestamp") {
      return new Date(value * 1000);
    }
    return new Date(value);
  }
  mapToDriverValue(value) {
    const unix = value.getTime();
    if (this.config.mode === "timestamp") {
      return Math.floor(unix / 1000);
    }
    return unix;
  }
}

class SQLiteBooleanBuilder extends SQLiteBaseIntegerBuilder {
  static [entityKind] = "SQLiteBooleanBuilder";
  constructor(name, mode) {
    super(name, "boolean", "SQLiteBoolean");
    this.config.mode = mode;
  }
  build(table) {
    return new SQLiteBoolean(table, this.config);
  }
}

class SQLiteBoolean extends SQLiteBaseInteger {
  static [entityKind] = "SQLiteBoolean";
  mode = this.config.mode;
  mapFromDriverValue(value) {
    return Number(value) === 1;
  }
  mapToDriverValue(value) {
    return value ? 1 : 0;
  }
}
function integer2(a, b) {
  const { name, config } = getColumnNameAndConfig(a, b);
  if (config?.mode === "timestamp" || config?.mode === "timestamp_ms") {
    return new SQLiteTimestampBuilder(name, config.mode);
  }
  if (config?.mode === "boolean") {
    return new SQLiteBooleanBuilder(name, config.mode);
  }
  return new SQLiteIntegerBuilder(name);
}

// ../node_modules/drizzle-orm/sqlite-core/columns/numeric.js
class SQLiteNumericBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteNumericBuilder";
  constructor(name) {
    super(name, "string", "SQLiteNumeric");
  }
  build(table) {
    return new SQLiteNumeric(table, this.config);
  }
}

class SQLiteNumeric extends SQLiteColumn {
  static [entityKind] = "SQLiteNumeric";
  mapFromDriverValue(value) {
    if (typeof value === "string")
      return value;
    return String(value);
  }
  getSQLType() {
    return "numeric";
  }
}

class SQLiteNumericNumberBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteNumericNumberBuilder";
  constructor(name) {
    super(name, "number", "SQLiteNumericNumber");
  }
  build(table) {
    return new SQLiteNumericNumber(table, this.config);
  }
}

class SQLiteNumericNumber extends SQLiteColumn {
  static [entityKind] = "SQLiteNumericNumber";
  mapFromDriverValue(value) {
    if (typeof value === "number")
      return value;
    return Number(value);
  }
  mapToDriverValue = String;
  getSQLType() {
    return "numeric";
  }
}

class SQLiteNumericBigIntBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteNumericBigIntBuilder";
  constructor(name) {
    super(name, "bigint", "SQLiteNumericBigInt");
  }
  build(table) {
    return new SQLiteNumericBigInt(table, this.config);
  }
}

class SQLiteNumericBigInt extends SQLiteColumn {
  static [entityKind] = "SQLiteNumericBigInt";
  mapFromDriverValue = BigInt;
  mapToDriverValue = String;
  getSQLType() {
    return "numeric";
  }
}
function numeric(a, b) {
  const { name, config } = getColumnNameAndConfig(a, b);
  const mode = config?.mode;
  return mode === "number" ? new SQLiteNumericNumberBuilder(name) : mode === "bigint" ? new SQLiteNumericBigIntBuilder(name) : new SQLiteNumericBuilder(name);
}

// ../node_modules/drizzle-orm/sqlite-core/columns/real.js
class SQLiteRealBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteRealBuilder";
  constructor(name) {
    super(name, "number", "SQLiteReal");
  }
  build(table) {
    return new SQLiteReal(table, this.config);
  }
}

class SQLiteReal extends SQLiteColumn {
  static [entityKind] = "SQLiteReal";
  getSQLType() {
    return "real";
  }
}
function real(name) {
  return new SQLiteRealBuilder(name ?? "");
}

// ../node_modules/drizzle-orm/sqlite-core/columns/text.js
class SQLiteTextBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteTextBuilder";
  constructor(name, config) {
    super(name, "string", "SQLiteText");
    this.config.enumValues = config.enum;
    this.config.length = config.length;
  }
  build(table) {
    return new SQLiteText(table, this.config);
  }
}

class SQLiteText extends SQLiteColumn {
  static [entityKind] = "SQLiteText";
  enumValues = this.config.enumValues;
  length = this.config.length;
  constructor(table, config) {
    super(table, config);
  }
  getSQLType() {
    return `text${this.config.length ? `(${this.config.length})` : ""}`;
  }
}

class SQLiteTextJsonBuilder extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteTextJsonBuilder";
  constructor(name) {
    super(name, "json", "SQLiteTextJson");
  }
  build(table) {
    return new SQLiteTextJson(table, this.config);
  }
}

class SQLiteTextJson extends SQLiteColumn {
  static [entityKind] = "SQLiteTextJson";
  getSQLType() {
    return "text";
  }
  mapFromDriverValue(value) {
    return JSON.parse(value);
  }
  mapToDriverValue(value) {
    return JSON.stringify(value);
  }
}
function text(a, b = {}) {
  const { name, config } = getColumnNameAndConfig(a, b);
  if (config.mode === "json") {
    return new SQLiteTextJsonBuilder(name);
  }
  return new SQLiteTextBuilder(name, config);
}

// ../node_modules/drizzle-orm/sqlite-core/columns/all.js
function getSQLiteColumnBuilders() {
  return {
    blob,
    customType,
    integer: integer2,
    numeric,
    real,
    text
  };
}

// ../node_modules/drizzle-orm/sqlite-core/table.js
var InlineForeignKeys = Symbol.for("drizzle:SQLiteInlineForeignKeys");

class SQLiteTable extends Table {
  static [entityKind] = "SQLiteTable";
  static Symbol = Object.assign({}, Table.Symbol, {
    InlineForeignKeys
  });
  [Table.Symbol.Columns];
  [InlineForeignKeys] = [];
  [Table.Symbol.ExtraConfigBuilder] = undefined;
}
function sqliteTableBase(name, columns, extraConfig, schema, baseName = name) {
  const rawTable = new SQLiteTable(name, schema, baseName);
  const parsedColumns = typeof columns === "function" ? columns(getSQLiteColumnBuilders()) : columns;
  const builtColumns = Object.fromEntries(Object.entries(parsedColumns).map(([name2, colBuilderBase]) => {
    const colBuilder = colBuilderBase;
    colBuilder.setName(name2);
    const column = colBuilder.build(rawTable);
    rawTable[InlineForeignKeys].push(...colBuilder.buildForeignKeys(column, rawTable));
    return [name2, column];
  }));
  const table = Object.assign(rawTable, builtColumns);
  table[Table.Symbol.Columns] = builtColumns;
  table[Table.Symbol.ExtraConfigColumns] = builtColumns;
  if (extraConfig) {
    table[SQLiteTable.Symbol.ExtraConfigBuilder] = extraConfig;
  }
  return table;
}
var sqliteTable = (name, columns, extraConfig) => {
  return sqliteTableBase(name, columns, extraConfig);
};

// ../node_modules/drizzle-orm/sqlite-core/indexes.js
class IndexBuilderOn {
  constructor(name, unique) {
    this.name = name;
    this.unique = unique;
  }
  static [entityKind] = "SQLiteIndexBuilderOn";
  on(...columns) {
    return new IndexBuilder(this.name, columns, this.unique);
  }
}

class IndexBuilder {
  static [entityKind] = "SQLiteIndexBuilder";
  config;
  constructor(name, columns, unique) {
    this.config = {
      name,
      columns,
      unique,
      where: undefined
    };
  }
  where(condition) {
    this.config.where = condition;
    return this;
  }
  build(table) {
    return new Index(this.config, table);
  }
}

class Index {
  static [entityKind] = "SQLiteIndex";
  config;
  constructor(config, table) {
    this.config = { ...config, table };
  }
}
function uniqueIndex(name) {
  return new IndexBuilderOn(name, true);
}

// src/schema.ts
var byteBlob = customType({
  dataType() {
    return "blob";
  },
  toDriver(value) {
    return value;
  },
  fromDriver(value) {
    return value instanceof Uint8Array ? value : new Uint8Array(value);
  }
});
var folders = sqliteTable("folders", {
  id: integer2("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  parentId: integer2("parent_id"),
  starred: integer2("starred", { mode: "boolean" }).notNull().default(false),
  collaboratorAccess: text("collaborator_access", {
    enum: ["full", "readonly", "off"]
  }),
  createdAt: integer2("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date),
  updatedAt: integer2("updated_at", { mode: "timestamp_ms" }),
  trashedAt: integer2("trashed_at", { mode: "timestamp_ms" })
});
var files = sqliteTable("files", {
  id: integer2("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  folderId: integer2("folder_id"),
  size: integer2("size").notNull(),
  mime: text("mime").notNull().default("application/octet-stream"),
  chunkCount: integer2("chunk_count").notNull(),
  status: text("status", { enum: ["uploading", "ready"] }).notNull().default("uploading"),
  starred: integer2("starred", { mode: "boolean" }).notNull().default(false),
  note: text("note").notNull().default(""),
  collaboratorAccess: text("collaborator_access", {
    enum: ["full", "readonly", "off"]
  }),
  lastOpenedAt: integer2("last_opened_at", { mode: "timestamp_ms" }),
  createdAt: integer2("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date),
  updatedAt: integer2("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date),
  trashedAt: integer2("trashed_at", { mode: "timestamp_ms" })
});
var blobStore = sqliteTable("blob_store", {
  id: integer2("id").primaryKey({ autoIncrement: true }),
  data: byteBlob("data").notNull(),
  size: integer2("size").notNull(),
  sha256: text("sha256").notNull(),
  createdAt: integer2("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date)
}, (table) => [uniqueIndex("blob_store_sha_size").on(table.sha256, table.size)]);
var settings = sqliteTable("settings", {
  id: integer2("id").primaryKey(),
  collaboratorAccess: text("collaborator_access", {
    enum: ["full", "readonly", "off"]
  }).notNull().default("readonly"),
  updatedAt: integer2("updated_at", { mode: "timestamp_ms" })
});
var chunks = sqliteTable("chunks", {
  id: integer2("id").primaryKey({ autoIncrement: true }),
  fileId: integer2("file_id").notNull(),
  idx: integer2("idx").notNull(),
  blobId: integer2("blob_id").notNull(),
  size: integer2("size").notNull(),
  sha256: text("sha256").notNull()
}, (table) => [uniqueIndex("chunks_file_idx").on(table.fileId, table.idx)]);

// src/actions.ts
var CHUNK_SIZE = 8 * 1024 * 1024;
var MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024;
var MAX_TEXT_BYTES = 128 * 1024 * 1024;
var MAX_NOTE_CHARS = 500;
var MAX_EDIT_BYTES = 2 * 1024 * 1024;
var MAX_EDIT_CHARS = 1e6;
var EDITABLE_TEXT_EXTS = new Set([
  "txt",
  "md",
  "markdown",
  "log",
  "json",
  "csv",
  "tsv",
  "xml",
  "html",
  "htm",
  "css",
  "js",
  "ts",
  "tsx",
  "jsx",
  "py",
  "java",
  "c",
  "h",
  "cpp",
  "go",
  "rs",
  "sh",
  "yml",
  "yaml",
  "toml",
  "ini",
  "conf",
  "srt",
  "ass",
  "lrc"
]);
var MAX_B64 = 12000000;

class HttpActionError extends Error {
  status;
  statusCode;
  httpStatus;
  status_code;
  code;
  error_code;
  constructor(status, code, message) {
    super(message);
    this.name = "Error";
    this.status = status;
    this.statusCode = status;
    this.httpStatus = status;
    this.status_code = status;
    this.code = code;
    this.error_code = code;
  }
}
var forbiddenError = (message) => new HttpActionError(403, "forbidden", message);
var conflictError = (message) => new HttpActionError(409, "version_conflict", message);
function collaboratorRole(ctx) {
  const viewer = ctx.viewer;
  if (!viewer)
    return null;
  if (viewer.source === "peer")
    return viewer.role;
  if (viewer.source === "local" && viewer.onBehalfOf)
    return viewer.onBehalfOf.role;
  return null;
}
async function globalCollaboratorAccess(ctx) {
  const db = ctx.db();
  const [row] = await db.select({ value: settings.collaboratorAccess }).from(settings).where(eq(settings.id, 1)).limit(1);
  return row?.value ?? "readonly";
}
async function accessContext(ctx) {
  const viewer = ctx.viewer;
  if (!viewer?.isOwner) {
    if (!viewer) {
      throw forbiddenError("\u65E0\u6743\u8BBF\u95EE\uFF1A\u672A\u9A8C\u8BC1\u8EAB\u4EFD\u7684\u8C03\u7528\u8005\u4E0D\u80FD\u8BBF\u95EE\u8FD9\u4E2A\u6587\u4EF6\u7A7A\u95F4\u3002");
    }
    if (collaboratorRole(ctx) === null) {
      throw forbiddenError("\u65E0\u6743\u8BBF\u95EE\uFF1A\u8FD9\u4E2A\u6587\u4EF6\u7A7A\u95F4\u53EA\u5BF9\u4E3B\u4EBA\u548C\u5DF2\u5206\u4EAB\u7684\u534F\u4F5C\u8005\u5F00\u653E\u3002");
    }
  }
  const db = ctx.db();
  const [global, folders2] = await Promise.all([
    globalCollaboratorAccess(ctx),
    allFolders(db)
  ]);
  return {
    isOwner: viewer?.isOwner === true,
    role: collaboratorRole(ctx),
    global,
    folders: folders2,
    byId: new Map(folders2.map((f) => [f.id, f]))
  };
}
function folderAccess(actx, folderId) {
  let cur = folderId !== null ? actx.byId.get(folderId) : undefined;
  let isSelf = true;
  const guard = new Set;
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    if (cur.collaboratorAccess !== null) {
      return { level: cur.collaboratorAccess, source: isSelf ? "self" : "folder" };
    }
    isSelf = false;
    cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
  }
  return { level: actx.global, source: "global" };
}
function fileAccess(actx, file) {
  if (file.collaboratorAccess !== null) {
    return { level: file.collaboratorAccess, source: "self" };
  }
  const fromFolder = folderAccess(actx, file.folderId);
  return {
    level: fromFolder.level,
    source: fromFolder.source === "global" ? "global" : "folder"
  };
}
function canWriteLevel(actx, level) {
  if (actx.isOwner)
    return true;
  return level === "full" && (actx.role === "use" || actx.role === "edit");
}
function levelVisible(actx, level) {
  return actx.isOwner || level !== "off";
}
function assertLevel(actx, level, mode, what) {
  if (actx.isOwner)
    return { canWrite: true };
  if (level === "off") {
    throw forbiddenError("\u65E0\u6743\u8BBF\u95EE\uFF1A\u4E3B\u4EBA\u5DF2\u5173\u95ED\u534F\u4F5C\u8005\u5BF9\u8FD9\u4E00\u9879\u7684\u8BBF\u95EE\u3002");
  }
  const canWrite = canWriteLevel(actx, level);
  if (mode === "write" && !canWrite) {
    throw forbiddenError(level === "readonly" ? `\u65E0\u6743\u4FEE\u6539\uFF1A\u4E3B\u4EBA\u5DF2\u628A${what}\u7684\u534F\u4F5C\u8005\u6743\u9650\u8BBE\u4E3A\u53EA\u8BFB\uFF0C\u53EA\u80FD\u67E5\u770B\u548C\u4E0B\u8F7D\u3002` : "\u65E0\u6743\u4FEE\u6539\uFF1A\u4F60\u5728\u8FD9\u4E2A\u6587\u4EF6\u7A7A\u95F4\u662F\u53EA\u8BFB\u534F\u4F5C\u8005\uFF0C\u53EA\u80FD\u67E5\u770B\u548C\u4E0B\u8F7D\u3002");
  }
  return { canWrite };
}
function assertFolderAccess(actx, folderId, mode, what = "\u8FD9\u4E2A\u6587\u4EF6\u5939") {
  return assertLevel(actx, folderAccess(actx, folderId).level, mode, what);
}
function assertFileAccess(actx, file, mode) {
  return assertLevel(actx, fileAccess(actx, file).level, mode, `\u6587\u4EF6\u300C${file.name}\u300D`);
}
async function assertFolderTreeWrite(ctx, actx, folderId) {
  if (actx.isOwner)
    return;
  const scope = descendantIds(actx.folders, [folderId]);
  for (const id of scope) {
    const folder = actx.byId.get(id);
    if (folder)
      assertFolderAccess(actx, id, "write", `\u6587\u4EF6\u5939\u300C${folder.name}\u300D`);
  }
  const db = ctx.db();
  const rows = await db.select({
    name: files.name,
    folderId: files.folderId,
    collaboratorAccess: files.collaboratorAccess
  }).from(files);
  for (const f of rows) {
    if (f.folderId === null || !scope.has(f.folderId))
      continue;
    assertLevel(actx, fileAccess(actx, f).level, "write", `\u6587\u4EF6\u300C${f.name}\u300D`);
  }
}
function extOf(name) {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : "";
}
async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function expectedChunkSize(file, idx) {
  if (file.size === 0)
    return 0;
  const start = idx * CHUNK_SIZE;
  return Math.min(CHUNK_SIZE, file.size - start);
}
function chunkCountFor(size) {
  return size === 0 ? 1 : Math.ceil(size / CHUNK_SIZE);
}
async function fetchChunkBytes(ctx, chunk) {
  const db = ctx.db();
  const [row] = await db.select({ data: blobStore.data }).from(blobStore).where(eq(blobStore.id, chunk.blobId)).limit(1);
  if (!row)
    throw new Error(`\u5206\u7247 ${chunk.idx + 1} \u7684\u5B58\u50A8\u5185\u5BB9\u7F3A\u5931`);
  const bytes = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
  if (bytes.length !== chunk.size) {
    throw new Error(`\u5206\u7247 ${chunk.idx + 1} \u5927\u5C0F\u4E0D\u7B26\uFF1A\u671F\u671B ${chunk.size}\uFF0C\u5B9E\u9645 ${bytes.length}`);
  }
  return bytes;
}
async function storeChunkBytes(db, bytes, hash) {
  const [existing] = await db.select({ id: blobStore.id }).from(blobStore).where(and(eq(blobStore.sha256, hash), eq(blobStore.size, bytes.length))).limit(1);
  if (existing)
    return existing.id;
  const [row] = await db.insert(blobStore).values({ data: bytes, size: bytes.length, sha256: hash }).returning({ id: blobStore.id });
  if (!row)
    throw new Error("\u5206\u7247\u843D\u76D8\u5931\u8D25\u3002");
  return row.id;
}
function decodeText(bytes) {
  if (bytes.length >= 3 && bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) {
    return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "UTF-8 (BOM)" };
  }
  if (bytes.length >= 2 && bytes[0] === 255 && bytes[1] === 254) {
    return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "UTF-16LE" };
  }
  if (bytes.length >= 2 && bytes[0] === 254 && bytes[1] === 255) {
    return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "UTF-16BE" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "UTF-8" };
  } catch {
    return { text: new TextDecoder("gb18030").decode(bytes), encoding: "GB18030" };
  }
}
var fileDto = object({
  id: number2(),
  name: string2(),
  folderId: number2().nullable(),
  size: number2(),
  mime: string2(),
  ext: string2(),
  chunkCount: number2(),
  status: _enum(["uploading", "ready"]),
  starred: boolean2(),
  note: string2(),
  collaboratorAccess: _enum(["inherit", "full", "readonly", "off"]),
  effectiveAccess: _enum(["full", "readonly", "off"]),
  effectiveSource: _enum(["self", "folder", "global"]),
  canWrite: boolean2(),
  createdAt: string2(),
  updatedAt: string2(),
  lastOpenedAt: string2().nullable(),
  trashedAt: string2().nullable(),
  path: string2().optional()
});
var folderDto = object({
  id: number2(),
  name: string2(),
  parentId: number2().nullable(),
  starred: boolean2(),
  collaboratorAccess: _enum(["inherit", "full", "readonly", "off"]),
  effectiveAccess: _enum(["full", "readonly", "off"]),
  effectiveSource: _enum(["self", "folder", "global"]),
  canWrite: boolean2(),
  fileCount: number2(),
  totalSize: number2(),
  createdAt: string2(),
  updatedAt: string2(),
  trashedAt: string2().nullable(),
  path: string2().optional()
});
var DOC_EXTS = new Set([
  "pdf",
  "doc",
  "docx",
  "txt",
  "md",
  "markdown",
  "rtf",
  "odt",
  "xls",
  "xlsx",
  "csv",
  "tsv",
  "ppt",
  "pptx",
  "epub",
  "mobi",
  "log",
  "json",
  "xml",
  "html",
  "htm",
  "srt",
  "ass",
  "lrc"
]);
var IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "avif", "heic", "tiff"]);
var ARCHIVE_EXTS = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "zst"]);
function categoryOf(name, mime) {
  const ext = extOf(name);
  if (ext === "skill")
    return "skill";
  if (IMAGE_EXTS.has(ext) || mime.startsWith("image/"))
    return "image";
  if (ARCHIVE_EXTS.has(ext))
    return "archive";
  if (DOC_EXTS.has(ext) || mime.startsWith("text/") || mime === "application/pdf")
    return "doc";
  return "other";
}
function toFileDto(actx, row, path) {
  const eff = fileAccess(actx, row);
  return {
    id: row.id,
    name: row.name,
    folderId: row.folderId,
    size: row.size,
    mime: row.mime,
    ext: extOf(row.name),
    chunkCount: row.chunkCount,
    status: row.status,
    starred: row.starred,
    note: row.note,
    collaboratorAccess: row.collaboratorAccess ?? "inherit",
    effectiveAccess: eff.level,
    effectiveSource: eff.source,
    canWrite: canWriteLevel(actx, eff.level),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lastOpenedAt: row.lastOpenedAt ? row.lastOpenedAt.toISOString() : null,
    trashedAt: row.trashedAt ? row.trashedAt.toISOString() : null,
    ...path !== undefined ? { path } : {}
  };
}
function toFolderDto(actx, row, path, stats) {
  const eff = folderAccess(actx, row.id);
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    starred: row.starred,
    collaboratorAccess: row.collaboratorAccess ?? "inherit",
    effectiveAccess: eff.level,
    effectiveSource: eff.source,
    canWrite: canWriteLevel(actx, eff.level),
    fileCount: stats?.fileCount ?? 0,
    totalSize: stats?.totalSize ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: (row.updatedAt ?? row.createdAt).toISOString(),
    trashedAt: row.trashedAt ? row.trashedAt.toISOString() : null,
    ...path !== undefined ? { path } : {}
  };
}
async function folderStatsMap(db, actx) {
  const folders2 = actx.folders;
  const rows = await db.select({
    folderId: files.folderId,
    size: files.size,
    status: files.status,
    trashedAt: files.trashedAt,
    collaboratorAccess: files.collaboratorAccess
  }).from(files);
  const result = new Map;
  for (const folder of folders2) {
    const scope = descendantIds(folders2, [folder.id]);
    let fileCount = 0;
    let totalSize = 0;
    for (const f of rows) {
      if (f.folderId === null || !scope.has(f.folderId))
        continue;
      if (f.trashedAt !== null)
        continue;
      if (!levelVisible(actx, fileAccess(actx, f).level))
        continue;
      fileCount += 1;
      if (f.status === "ready")
        totalSize += f.size;
    }
    result.set(folder.id, { fileCount, totalSize });
  }
  return result;
}
async function allFolders(db) {
  return db.select().from(folders).orderBy(asc(folders.name));
}
function descendantIds(folders2, rootIds) {
  const result = new Set(rootIds);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders2) {
      if (f.parentId !== null && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id);
        grew = true;
      }
    }
  }
  return result;
}
function trashedFolderScope(folders2) {
  const roots = folders2.filter((f) => f.trashedAt !== null).map((f) => f.id);
  return descendantIds(folders2, roots);
}
function safeZipPath(path, fallback) {
  const parts = path.split(/[\\/]+/).map((part) => part.trim()).filter((part) => part !== "" && part !== "." && part !== "..");
  return parts.length > 0 ? parts.join("/") : fallback;
}
function visibleFolderPath(actx, folderId) {
  if (folderId === null)
    return "";
  const parts = [];
  let cur = actx.byId.get(folderId);
  const guard = new Set;
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    parts.unshift(levelVisible(actx, folderAccess(actx, cur.id).level) ? cur.name : "\u2026");
    cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
  }
  return parts.join("/");
}
async function getFile(db, id) {
  const [row] = await db.select().from(files).where(eq(files.id, id)).limit(1);
  if (!row)
    throw new Error("\u6587\u4EF6\u4E0D\u5B58\u5728\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5F7B\u5E95\u5220\u9664\u3002");
  return row;
}
async function getFolder(db, id) {
  const [row] = await db.select().from(folders).where(eq(folders.id, id)).limit(1);
  if (!row)
    throw new Error("\u6587\u4EF6\u5939\u4E0D\u5B58\u5728\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5F7B\u5E95\u5220\u9664\u3002");
  return row;
}
async function assertFolderUsable(db, folderId) {
  if (folderId === null)
    return;
  const folder = await getFolder(db, folderId);
  if (folder.trashedAt !== null)
    throw new Error("\u76EE\u6807\u6587\u4EF6\u5939\u5728\u56DE\u6536\u7AD9\u91CC\uFF0C\u5148\u6062\u590D\u518D\u64CD\u4F5C\u3002");
}
async function purgeFiles(ctx, fileIds) {
  if (fileIds.length === 0)
    return;
  const db = ctx.db();
  const chunkRows = await db.select().from(chunks).where(inArray(chunks.fileId, fileIds));
  const blobIds = [...new Set(chunkRows.map((c) => c.blobId))];
  await db.delete(chunks).where(inArray(chunks.fileId, fileIds));
  await db.delete(files).where(inArray(files.id, fileIds));
  for (const blobId of blobIds) {
    const [ref] = await db.select({ id: chunks.id }).from(chunks).where(eq(chunks.blobId, blobId)).limit(1);
    if (!ref) {
      await db.delete(blobStore).where(eq(blobStore.id, blobId));
    }
  }
}
function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0;i < bin.length; i += 1)
    bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function bytesToB64(bytes) {
  let bin = "";
  const STEP = 32768;
  for (let i = 0;i < bytes.length; i += STEP) {
    bin += String.fromCharCode(...bytes.subarray(i, i + STEP));
  }
  return btoa(bin);
}
var safeName = (v) => !v.includes("/") && !v.includes("\\") && v !== "." && v !== "..";
var nameField = string2().trim().min(1, "\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A").max(512).refine(safeName, "\u540D\u79F0\u4E0D\u80FD\u5305\u542B / \u6216 \\\uFF0C\u4E5F\u4E0D\u80FD\u662F . \u6216 ..");
var folderNameField = string2().trim().min(1, "\u6587\u4EF6\u5939\u540D\u4E0D\u80FD\u4E3A\u7A7A").max(255).refine(safeName, "\u6587\u4EF6\u5939\u540D\u4E0D\u80FD\u5305\u542B / \u6216 \\\uFF0C\u4E5F\u4E0D\u80FD\u662F . \u6216 ..");
async function purgeItemsInternal(ctx, fileIdsIn, folderIdsIn) {
  const db = ctx.db();
  const folders2 = await allFolders(db);
  const folderScope = descendantIds(folders2, folderIdsIn);
  const allFiles = await db.select().from(files);
  const fileIds = new Set(fileIdsIn);
  for (const f of allFiles) {
    if (f.folderId !== null && folderScope.has(f.folderId))
      fileIds.add(f.id);
  }
  await purgeFiles(ctx, [...fileIds]);
  let purgedFolders = 0;
  for (const id of folderScope) {
    await db.delete(folders).where(eq(folders.id, id));
    purgedFolders += 1;
  }
  return { purgedFiles: fileIds.size, purgedFolders };
}
function uniqueName(name, taken, suffix) {
  if (!taken.has(name))
    return name;
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = `${base} (${suffix})${ext}`;
  for (let n = 2;taken.has(candidate); n += 1) {
    candidate = `${base} (${suffix} ${n})${ext}`;
  }
  return candidate;
}
async function siblingNames(db, actx, parentId) {
  const fileRows = await db.select({
    name: files.name,
    folderId: files.folderId,
    collaboratorAccess: files.collaboratorAccess
  }).from(files).where(and(parentId === null ? isNull(files.folderId) : eq(files.folderId, parentId), isNull(files.trashedAt)));
  const folderRows = actx.folders.filter((f) => f.parentId === parentId && f.trashedAt === null);
  return new Set([
    ...fileRows.filter((r) => levelVisible(actx, fileAccess(actx, r).level)).map((r) => r.name),
    ...folderRows.filter((f) => levelVisible(actx, folderAccess(actx, f.id).level)).map((f) => f.name)
  ]);
}
function copyName(name, taken, isFolder) {
  const dot = isFolder ? -1 : name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = `${base} \u526F\u672C${ext}`;
  for (let n = 2;taken.has(candidate); n += 1)
    candidate = `${base} \u526F\u672C ${n}${ext}`;
  return candidate;
}
async function insertFileCopy(db, src, targetFolderId, name, preserveAccess) {
  const [row] = await db.insert(files).values({
    name,
    folderId: targetFolderId,
    size: src.size,
    mime: src.mime,
    chunkCount: src.chunkCount,
    status: "ready",
    note: src.note,
    collaboratorAccess: preserveAccess ? src.collaboratorAccess : null
  }).returning();
  if (!row)
    throw new Error("\u590D\u5236\u5931\u8D25\u3002");
  const srcChunks = await db.select().from(chunks).where(eq(chunks.fileId, src.id)).orderBy(asc(chunks.idx));
  for (const c of srcChunks) {
    await db.insert(chunks).values({
      fileId: row.id,
      idx: c.idx,
      blobId: c.blobId,
      size: c.size,
      sha256: c.sha256
    });
  }
  return row;
}
function liveDescendantIds(folders2, rootId) {
  const result = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders2) {
      if (f.parentId !== null && result.has(f.parentId) && !result.has(f.id) && f.trashedAt === null) {
        result.add(f.id);
        grew = true;
      }
    }
  }
  return result;
}
async function copyFolderTree(ctx, actx, src, targetParentId, name) {
  const db = ctx.db();
  const [root] = await db.insert(folders).values({ name, parentId: targetParentId, updatedAt: new Date }).returning();
  if (!root)
    throw new Error("\u590D\u5236\u5931\u8D25\u3002");
  const visited = new Set([src.id]);
  const walk = async (srcFolder, dstFolderId) => {
    const fileRows = await db.select().from(files).where(eq(files.folderId, srcFolder.id)).orderBy(asc(files.name));
    for (const f of fileRows) {
      if (f.trashedAt !== null || f.status !== "ready")
        continue;
      await insertFileCopy(db, f, dstFolderId, f.name, true);
    }
    const childFolders = actx.folders.filter((f) => f.parentId === srcFolder.id && f.trashedAt === null && !visited.has(f.id));
    for (const child of childFolders) {
      visited.add(child.id);
      const [dstChild] = await db.insert(folders).values({
        name: child.name,
        parentId: dstFolderId,
        collaboratorAccess: child.collaboratorAccess,
        updatedAt: new Date
      }).returning();
      if (!dstChild)
        throw new Error("\u590D\u5236\u5931\u8D25\u3002");
      await walk(child, dstChild.id);
    }
  };
  await walk(src, root.id);
  return root;
}
var Actions = {
  listFolder: defineAction({
    description: "\u5217\u51FA\u67D0\u4E2A\u6587\u4EF6\u5939\uFF08folderId \u4E3A null \u662F\u6839\u76EE\u5F55\uFF09\u91CC\u7684\u5B50\u6587\u4EF6\u5939\u4E0E\u6587\u4EF6\uFF0C\u542B\u9762\u5305\u5C51\u8DEF\u5F84\uFF1B\u5BF9\u534F\u4F5C\u8005\u5173\u95ED\u7684\u9879\u4E0D\u51FA\u73B0\uFF0C\u5168\u5C40\u5173\u95ED\u65F6\u5355\u72EC\u5F00\u653E\u7684\u9879\u4ECD\u51FA\u73B0\u3002",
    request: object({ folderId: number2().int().positive().nullable() }),
    response: object({
      folder: folderDto.nullable(),
      breadcrumb: array(object({
        id: number2().nullable(),
        name: string2(),
        accessible: boolean2()
      })),
      folders: array(folderDto),
      files: array(fileDto)
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      let folder = null;
      if (args.folderId !== null) {
        folder = await getFolder(db, args.folderId);
        if (scope.has(folder.id))
          throw new Error("\u8FD9\u4E2A\u6587\u4EF6\u5939\u5728\u56DE\u6536\u7AD9\u91CC\u3002");
        assertFolderAccess(actx, folder.id, "read");
      }
      const breadcrumb = [
        { id: null, name: "\u6211\u7684\u6587\u4EF6", accessible: true }
      ];
      if (folder) {
        const chain = [];
        let cur = folder;
        const guard = new Set;
        while (cur && !guard.has(cur.id)) {
          guard.add(cur.id);
          chain.unshift(cur);
          cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
        }
        for (const f of chain) {
          const visible = levelVisible(actx, folderAccess(actx, f.id).level);
          breadcrumb.push({
            id: f.id,
            name: visible ? f.name : "\u2026",
            accessible: visible
          });
        }
      }
      const childFolders = folders2.filter((f) => f.parentId === args.folderId && f.trashedAt === null && levelVisible(actx, folderAccess(actx, f.id).level));
      const fileRows = await db.select().from(files).where(and(args.folderId === null ? isNull(files.folderId) : eq(files.folderId, args.folderId), isNull(files.trashedAt))).orderBy(asc(files.name));
      const stats = await folderStatsMap(db, actx);
      return {
        folder: folder ? toFolderDto(actx, folder, undefined, stats.get(folder.id)) : null,
        breadcrumb,
        folders: childFolders.map((f) => toFolderDto(actx, f, undefined, stats.get(f.id))),
        files: fileRows.filter((f) => levelVisible(actx, fileAccess(actx, f).level)).map((f) => toFileDto(actx, f))
      };
    }
  }),
  searchFiles: defineAction({
    description: "\u6309\u6587\u4EF6\u540D/\u5907\u6CE8\u641C\u7D22\u5168\u90E8\u672A\u5220\u9664\u7684\u6587\u4EF6\uFF08\u6587\u4EF6\u5939\u6309\u540D\u79F0\uFF09\uFF0C\u8FD4\u56DE\u6240\u5728\u8DEF\u5F84\uFF1B\u5BF9\u534F\u4F5C\u8005\u5173\u95ED\u7684\u9879\u4E0D\u51FA\u73B0\u3002",
    request: object({ query: string2().trim().min(1).max(200) }),
    response: object({ folders: array(folderDto), files: array(fileDto) }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const q = args.query.toLowerCase();
      const matchedFolders = folders2.filter((f) => !scope.has(f.id) && f.name.toLowerCase().includes(q) && levelVisible(actx, folderAccess(actx, f.id).level));
      const pattern = `%${args.query.replace(/[%_\\]/g, "\\$&")}%`;
      const rows = await db.select().from(files).where(and(or(like(files.name, pattern), like(files.note, pattern)), isNull(files.trashedAt))).orderBy(asc(files.name)).limit(500);
      const visible = rows.filter((f) => (f.folderId === null || !scope.has(f.folderId)) && levelVisible(actx, fileAccess(actx, f).level));
      const stats = await folderStatsMap(db, actx);
      return {
        folders: matchedFolders.map((f) => toFolderDto(actx, f, visibleFolderPath(actx, f.parentId), stats.get(f.id))),
        files: visible.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId)))
      };
    }
  }),
  listAllFolders: defineAction({
    description: "\u5217\u51FA\u5168\u90E8\u672A\u5220\u9664\u6587\u4EF6\u5939\uFF08id/\u540D\u79F0/\u7236\u7EA7\uFF09\uFF0C\u4F9B\u79FB\u52A8/\u590D\u5236\u76EE\u6807\u6811\u5F62\u9009\u62E9\u5668\u4E0E\u76EE\u5F55\u6811\u4F7F\u7528\u3002",
    request: object({}),
    response: object({ folders: array(folderDto) }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const stats = await folderStatsMap(db, actx);
      return {
        folders: folders2.filter((f) => !scope.has(f.id) && levelVisible(actx, folderAccess(actx, f.id).level)).map((f) => toFolderDto(actx, f, visibleFolderPath(actx, f.id), stats.get(f.id)))
      };
    }
  }),
  createFolder: defineAction({
    description: "\u5728\u6307\u5B9A\u7236\u6587\u4EF6\u5939\uFF08null \u4E3A\u6839\u76EE\u5F55\uFF09\u4E0B\u65B0\u5EFA\u6587\u4EF6\u5939\uFF1B\u540C\u540D\u6587\u4EF6\u5939\u5DF2\u5B58\u5728\u65F6\u76F4\u63A5\u8FD4\u56DE\u5DF2\u6709\u7684\uFF08\u4E0A\u4F20\u6574\u4E2A\u6587\u4EF6\u5939\u65F6\u9010\u7EA7\u5EFA\u76EE\u5F55\u9760\u8FD9\u4E2A\u5E42\u7B49\uFF09\u3002",
    request: object({
      name: folderNameField,
      parentId: number2().int().positive().nullable()
    }),
    response: object({ folder: folderDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      await assertFolderUsable(db, args.parentId);
      assertFolderAccess(actx, args.parentId, "write", "\u76EE\u6807\u6587\u4EF6\u5939");
      const siblings = await db.select().from(folders).where(and(args.parentId === null ? isNull(folders.parentId) : eq(folders.parentId, args.parentId), eq(folders.name, args.name), isNull(folders.trashedAt)));
      const existing = siblings.find((f) => levelVisible(actx, folderAccess(actx, f.id).level));
      if (existing) {
        assertFolderAccess(actx, existing.id, "write", `\u6587\u4EF6\u5939\u300C${existing.name}\u300D`);
        return { folder: toFolderDto(actx, existing) };
      }
      const [row] = await db.insert(folders).values({ name: args.name, parentId: args.parentId }).returning();
      if (!row)
        throw new Error("\u65B0\u5EFA\u6587\u4EF6\u5939\u5931\u8D25\u3002");
      ctx.invalidateQueries();
      return { folder: toFolderDto(actx, row) };
    }
  }),
  renameItem: defineAction({
    description: "\u91CD\u547D\u540D\u4E00\u4E2A\u6587\u4EF6\u6216\u6587\u4EF6\u5939\uFF08fileId \u4E0E folderId \u4E8C\u9009\u4E00\uFF09\u3002",
    request: object({
      fileId: number2().int().positive().nullable(),
      folderId: number2().int().positive().nullable(),
      name: string2().trim().min(1, "\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A").max(512).refine(safeName, "\u540D\u79F0\u4E0D\u80FD\u5305\u542B / \u6216 \\\uFF0C\u4E5F\u4E0D\u80FD\u662F . \u6216 ..")
    }),
    response: object({ ok: boolean2(), name: string2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      if (args.fileId !== null) {
        const file = await getFile(db, args.fileId);
        assertFileAccess(actx, file, "write");
        if (args.name !== file.name) {
          const siblings = await db.select({
            folderId: files.folderId,
            collaboratorAccess: files.collaboratorAccess
          }).from(files).where(and(file.folderId === null ? isNull(files.folderId) : eq(files.folderId, file.folderId), eq(files.name, args.name), isNull(files.trashedAt)));
          if (siblings.some((r) => levelVisible(actx, fileAccess(actx, r).level))) {
            throw new Error(`\u540C\u4E00\u6587\u4EF6\u5939\u91CC\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u300C${args.name}\u300D\uFF0C\u6CA1\u6709\u6539\u540D\uFF0C\u4E5F\u6CA1\u6709\u8986\u76D6\u5B83\u3002\u6362\u4E2A\u540D\u5B57\u518D\u8BD5\u3002`);
          }
          const folderClash = actx.folders.filter((f) => f.parentId === file.folderId && f.name === args.name && f.trashedAt === null && levelVisible(actx, folderAccess(actx, f.id).level));
          if (folderClash.length > 0) {
            throw new Error(`\u540C\u4E00\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u5939\u300C${args.name}\u300D\uFF0C\u6CA1\u6709\u6539\u540D\u3002\u6362\u4E2A\u540D\u5B57\u518D\u8BD5\u3002`);
          }
        }
        await db.update(files).set({ name: args.name, updatedAt: new Date }).where(eq(files.id, args.fileId));
      } else if (args.folderId !== null) {
        if (args.name.length > 255)
          throw new Error("\u6587\u4EF6\u5939\u540D\u6700\u957F 255 \u4E2A\u5B57\u7B26\u3002");
        const folder = await getFolder(db, args.folderId);
        assertFolderAccess(actx, folder.id, "write", `\u6587\u4EF6\u5939\u300C${folder.name}\u300D`);
        try {
          await assertFolderTreeWrite(ctx, actx, folder.id);
        } catch {
          throw forbiddenError("\u65E0\u6743\u4FEE\u6539\uFF1A\u8FD9\u4E2A\u6587\u4EF6\u5939\u91CC\u6709\u534F\u4F5C\u8005\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\u7684\u9879\uFF0C\u4E0D\u80FD\u91CD\u547D\u540D\u6574\u4E2A\u6587\u4EF6\u5939\u3002");
        }
        if (args.name !== folder.name) {
          const siblings = actx.folders.filter((f) => f.parentId === folder.parentId && f.name === args.name && f.trashedAt === null && f.id !== folder.id && levelVisible(actx, folderAccess(actx, f.id).level));
          if (siblings.length > 0) {
            throw new Error(`\u540C\u4E00\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u5939\u300C${args.name}\u300D\uFF0C\u6CA1\u6709\u6539\u540D\uFF0C\u4E5F\u6CA1\u6709\u8986\u76D6\u5B83\u3002\u6362\u4E2A\u540D\u5B57\u518D\u8BD5\u3002`);
          }
          const fileClashRows = await db.select({
            folderId: files.folderId,
            collaboratorAccess: files.collaboratorAccess
          }).from(files).where(and(folder.parentId === null ? isNull(files.folderId) : eq(files.folderId, folder.parentId), eq(files.name, args.name), isNull(files.trashedAt)));
          if (fileClashRows.some((r) => levelVisible(actx, fileAccess(actx, r).level))) {
            throw new Error(`\u540C\u4E00\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u300C${args.name}\u300D\uFF0C\u6CA1\u6709\u6539\u540D\u3002\u6362\u4E2A\u540D\u5B57\u518D\u8BD5\u3002`);
          }
        }
        await db.update(folders).set({ name: args.name, updatedAt: new Date }).where(eq(folders.id, args.folderId));
      } else {
        throw new Error("\u6CA1\u6709\u6307\u5B9A\u8981\u91CD\u547D\u540D\u7684\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u3002");
      }
      ctx.invalidateQueries();
      return { ok: true, name: args.name };
    }
  }),
  batchRenameItems: defineAction({
    description: "\u6279\u91CF\u91CD\u547D\u540D\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\uFF1A\u6BCF\u9879\u7ED9\u51FA fileId/folderId \u4E0E\u65B0\u540D\uFF0C\u9010\u9879\u6821\u9A8C\u4E0D\u8986\u76D6\u540C\u540D\u9879\uFF0C\u8FD4\u56DE\u9010\u9879\u6210\u529F/\u5931\u8D25\u62A5\u544A\u3002",
    request: object({
      items: array(object({
        fileId: number2().int().positive().nullable(),
        folderId: number2().int().positive().nullable(),
        name: string2().trim().min(1, "\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A").max(512).refine(safeName, "\u540D\u79F0\u4E0D\u80FD\u5305\u542B / \u6216 \\\uFF0C\u4E5F\u4E0D\u80FD\u662F . \u6216 ..")
      })).min(1).max(500)
    }),
    response: object({
      renamed: number2(),
      results: array(object({
        oldName: string2(),
        newName: string2(),
        ok: boolean2(),
        reason: string2().optional()
      }))
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const plans = [];
      const seenKeys = new Set;
      const allFileRows = await db.select({
        id: files.id,
        name: files.name,
        folderId: files.folderId,
        collaboratorAccess: files.collaboratorAccess,
        trashedAt: files.trashedAt
      }).from(files);
      const fileById = new Map(allFileRows.map((r) => [r.id, r]));
      for (let index = 0;index < args.items.length; index += 1) {
        const item = args.items[index];
        const kind = item.fileId !== null ? "file" : "folder";
        const id = item.fileId ?? item.folderId ?? 0;
        const plan = {
          index,
          kind,
          id,
          oldName: "",
          newName: item.name,
          parentId: null,
          ok: false
        };
        plans.push(plan);
        if (item.fileId === null && item.folderId === null) {
          plan.reason = "\u6CA1\u6709\u6307\u5B9A\u8981\u91CD\u547D\u540D\u7684\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u3002";
          continue;
        }
        const key = `${kind}:${id}`;
        if (seenKeys.has(key)) {
          plan.reason = "\u540C\u4E00\u9879\u5728\u8FD9\u4E00\u6279\u91CC\u51FA\u73B0\u4E86\u4E24\u6B21\uFF0C\u53EA\u6539\u7B2C\u4E00\u6B21\u3002";
          continue;
        }
        seenKeys.add(key);
        try {
          if (kind === "file") {
            const row = fileById.get(id);
            if (!row)
              throw new Error("\u6587\u4EF6\u4E0D\u5B58\u5728\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5F7B\u5E95\u5220\u9664\u3002");
            if (levelVisible(actx, fileAccess(actx, row).level))
              plan.oldName = row.name;
            const file = await getFile(db, id);
            assertFileAccess(actx, file, "write");
            if (file.trashedAt !== null)
              throw new Error("\u8FD9\u4E2A\u6587\u4EF6\u5728\u56DE\u6536\u7AD9\u91CC\uFF0C\u5148\u6062\u590D\u518D\u91CD\u547D\u540D\u3002");
            plan.parentId = file.folderId;
          } else {
            const folder = actx.byId.get(id);
            if (!folder)
              throw new Error("\u6587\u4EF6\u5939\u4E0D\u5B58\u5728\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5F7B\u5E95\u5220\u9664\u3002");
            if (levelVisible(actx, folderAccess(actx, folder.id).level)) {
              plan.oldName = folder.name;
            }
            if (item.name.length > 255)
              throw new Error("\u6587\u4EF6\u5939\u540D\u6700\u957F 255 \u4E2A\u5B57\u7B26\u3002");
            assertFolderAccess(actx, folder.id, "write", `\u6587\u4EF6\u5939\u300C${folder.name}\u300D`);
            try {
              await assertFolderTreeWrite(ctx, actx, folder.id);
            } catch {
              throw forbiddenError("\u65E0\u6743\u4FEE\u6539\uFF1A\u8FD9\u4E2A\u6587\u4EF6\u5939\u91CC\u6709\u534F\u4F5C\u8005\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\u7684\u9879\uFF0C\u4E0D\u80FD\u91CD\u547D\u540D\u6574\u4E2A\u6587\u4EF6\u5939\u3002");
            }
            if (folder.trashedAt !== null) {
              throw new Error("\u8FD9\u4E2A\u6587\u4EF6\u5939\u5728\u56DE\u6536\u7AD9\u91CC\uFF0C\u5148\u6062\u590D\u518D\u91CD\u547D\u540D\u3002");
            }
            plan.parentId = folder.parentId;
          }
          plan.ok = true;
        } catch (err) {
          plan.reason = err instanceof Error ? err.message : "\u91CD\u547D\u540D\u5931\u8D25\u3002";
        }
      }
      const batchFileIds = new Set(plans.filter((p) => p.kind === "file").map((p) => p.id));
      const batchFolderIds = new Set(plans.filter((p) => p.kind === "folder").map((p) => p.id));
      const byParentName = new Map;
      for (const plan of plans) {
        if (!plan.ok || plan.newName === plan.oldName)
          continue;
        const groupKey = `${plan.parentId ?? "root"}\x00${plan.newName}`;
        const group = byParentName.get(groupKey) ?? [];
        group.push(plan);
        byParentName.set(groupKey, group);
      }
      for (const group of byParentName.values()) {
        if (group.length < 2)
          continue;
        for (const plan of group) {
          plan.ok = false;
          plan.reason = `\u8FD9\u4E00\u6279\u91CC\u6709 ${group.length} \u9879\u8981\u6539\u6210\u540C\u540D\u300C${plan.newName}\u300D\uFF0C\u6CA1\u6709\u6539\u540D\u3002`;
        }
      }
      for (const plan of plans) {
        if (!plan.ok || plan.newName === plan.oldName)
          continue;
        const folderClash = actx.folders.some((f) => f.parentId === plan.parentId && f.name === plan.newName && f.trashedAt === null && !batchFolderIds.has(f.id) && levelVisible(actx, folderAccess(actx, f.id).level));
        const fileClash = allFileRows.some((r) => r.folderId === plan.parentId && r.name === plan.newName && r.trashedAt === null && !batchFileIds.has(r.id) && levelVisible(actx, fileAccess(actx, r).level));
        if (folderClash || fileClash) {
          plan.ok = false;
          plan.reason = `\u540C\u4E00\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D${folderClash ? "\u6587\u4EF6\u5939" : "\u6587\u4EF6"}\u300C${plan.newName}\u300D\uFF0C\u6CA1\u6709\u6539\u540D\uFF0C\u4E5F\u6CA1\u6709\u8986\u76D6\u5B83\u3002`;
        }
      }
      const takenNames = new Set([
        ...actx.folders.map((f) => f.name),
        ...allFileRows.map((r) => r.name),
        ...plans.map((p) => p.newName)
      ]);
      const stamp = Date.now().toString(36);
      let renamed = 0;
      const applyName = async (plan, name) => {
        if (plan.kind === "file") {
          await db.update(files).set({ name, updatedAt: new Date }).where(eq(files.id, plan.id));
        } else {
          await db.update(folders).set({ name, updatedAt: new Date }).where(eq(folders.id, plan.id));
        }
      };
      for (const plan of plans) {
        if (!plan.ok || plan.newName === plan.oldName)
          continue;
        let tempName = `.\u6279\u91CF\u91CD\u547D\u540D\u4E34\u65F6-${plan.kind}${plan.id}-${stamp}`;
        let suffix = 0;
        while (takenNames.has(tempName)) {
          suffix += 1;
          tempName = `.\u6279\u91CF\u91CD\u547D\u540D\u4E34\u65F6-${plan.kind}${plan.id}-${stamp}-${suffix}`;
        }
        takenNames.add(tempName);
        try {
          await applyName(plan, tempName);
          plan.tempName = tempName;
        } catch (err) {
          plan.ok = false;
          plan.reason = err instanceof Error ? err.message : "\u91CD\u547D\u540D\u5931\u8D25\u3002";
        }
      }
      for (const plan of plans) {
        if (!plan.ok)
          continue;
        if (plan.newName === plan.oldName) {
          plan.reason = "\u540D\u79F0\u672A\u53D8";
          continue;
        }
        if (!plan.tempName)
          continue;
        try {
          await applyName(plan, plan.newName);
          renamed += 1;
        } catch (err) {
          plan.ok = false;
          plan.reason = err instanceof Error ? err.message : "\u91CD\u547D\u540D\u5931\u8D25\u3002";
          try {
            await applyName(plan, plan.oldName);
          } catch {
            plan.reason += `\uFF1B\u4E14\u6CA1\u80FD\u6539\u56DE\u65E7\u540D\uFF0C\u73B0\u5728\u53EB\u300C${plan.tempName}\u300D\u3002`;
          }
        }
      }
      if (renamed > 0)
        ctx.invalidateQueries();
      return {
        renamed,
        results: plans.map((p) => ({
          oldName: p.oldName,
          newName: p.newName,
          ok: p.ok,
          ...p.reason ? { reason: p.reason } : {}
        }))
      };
    }
  }),
  setStarred: defineAction({
    description: "\u7ED9\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\u52A0\u661F\u6807\u6216\u53D6\u6D88\u661F\u6807\uFF08\u661F\u6807\u9875\u96C6\u4E2D\u663E\u793A\uFF09\u3002",
    request: object({
      fileIds: array(number2().int().positive()).max(1000),
      folderIds: array(number2().int().positive()).max(1000),
      starred: boolean2()
    }),
    response: object({ updated: number2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        assertFolderAccess(actx, id, "write", `\u6587\u4EF6\u5939\u300C${folder.name}\u300D`);
      }
      let updated = 0;
      if (args.fileIds.length > 0) {
        await db.update(files).set({ starred: args.starred }).where(inArray(files.id, args.fileIds));
        updated += args.fileIds.length;
      }
      if (args.folderIds.length > 0) {
        await db.update(folders).set({ starred: args.starred }).where(inArray(folders.id, args.folderIds));
        updated += args.folderIds.length;
      }
      ctx.invalidateQueries();
      return { updated };
    }
  }),
  touchFile: defineAction({
    description: "\u8BB0\u5F55\u6587\u4EF6\u88AB\u6253\u5F00\uFF08\u9884\u89C8/\u4E0B\u8F7D\uFF09\uFF0C\u4F9B\u300C\u6700\u8FD1\u4F7F\u7528\u300D\u6392\u5E8F\u3002",
    request: object({ fileId: number2().int().positive() }),
    response: object({ ok: boolean2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      const { canWrite } = assertFileAccess(actx, file, "read");
      if (!canWrite)
        return { ok: true };
      await db.update(files).set({ lastOpenedAt: new Date }).where(eq(files.id, args.fileId));
      ctx.invalidateQueries();
      return { ok: true };
    }
  }),
  listRecent: defineAction({
    description: "\u6700\u8FD1\u4F7F\u7528\uFF1A\u6309\u6700\u8FD1\u6253\u5F00\uFF08\u6CA1\u6253\u5F00\u8FC7\u6309\u66F4\u65B0\uFF09\u5012\u5E8F\u5217\u51FA\u672A\u5220\u9664\u7684\u5DF2\u4F20\u5B8C\u6587\u4EF6\uFF0C\u542B\u6240\u5728\u8DEF\u5F84\u3002",
    request: object({ limit: number2().int().min(1).max(500).default(100) }),
    response: object({ files: array(fileDto) }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const rows = await db.select().from(files).where(and(eq(files.status, "ready"), isNull(files.trashedAt))).orderBy(desc(files.updatedAt));
      const visible = rows.filter((f) => (f.folderId === null || !scope.has(f.folderId)) && levelVisible(actx, fileAccess(actx, f).level)).sort((a, b) => {
        const ta = (a.lastOpenedAt ?? a.updatedAt).getTime();
        const tb = (b.lastOpenedAt ?? b.updatedAt).getTime();
        return tb - ta;
      }).slice(0, args.limit);
      return {
        files: visible.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId)))
      };
    }
  }),
  listStarred: defineAction({
    description: "\u5DF2\u52A0\u661F\u6807\uFF1A\u5217\u51FA\u5168\u90E8\u661F\u6807\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\uFF08\u672A\u5220\u9664\uFF09\uFF0C\u542B\u6240\u5728\u8DEF\u5F84\u4E0E\u6587\u4EF6\u5939\u6587\u4EF6\u6570\u3002",
    request: object({}),
    response: object({ folders: array(folderDto), files: array(fileDto) }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const stats = await folderStatsMap(db, actx);
      const starredFolders = folders2.filter((f) => f.starred && !scope.has(f.id) && levelVisible(actx, folderAccess(actx, f.id).level));
      const rows = await db.select().from(files).where(and(eq(files.status, "ready"), isNull(files.trashedAt), eq(files.starred, true))).orderBy(desc(files.updatedAt));
      const visible = rows.filter((f) => (f.folderId === null || !scope.has(f.folderId)) && levelVisible(actx, fileAccess(actx, f).level));
      return {
        folders: starredFolders.map((f) => toFolderDto(actx, f, visibleFolderPath(actx, f.parentId), stats.get(f.id))),
        files: visible.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId)))
      };
    }
  }),
  moveItems: defineAction({
    description: "\u628A\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\u79FB\u52A8\u5230\u76EE\u6807\u6587\u4EF6\u5939\uFF08null \u4E3A\u6839\u76EE\u5F55\uFF09\uFF1B\u6587\u4EF6\u5939\u4E0D\u80FD\u79FB\u8FDB\u81EA\u5DF1\u6216\u5B50\u6587\u4EF6\u5939\uFF08\u73AF\u8DEF\u68C0\u67E5\uFF09\uFF1B\u76EE\u6807\u5DF2\u6709\u540C\u540D\u65F6\u8BE5\u9879\u8DF3\u8FC7\u4E0D\u8986\u76D6\uFF0C\u9010\u4E2A\u62A5\u544A moved/skipped \u4E0E\u539F\u56E0\u3002",
    request: object({
      fileIds: array(number2().int().positive()).max(1000),
      folderIds: array(number2().int().positive()).max(1000),
      targetFolderId: number2().int().positive().nullable()
    }),
    response: object({
      movedFiles: number2(),
      movedFolders: number2(),
      results: array(object({
        name: string2(),
        kind: _enum(["file", "folder"]),
        status: _enum(["moved", "skipped"]),
        reason: string2().nullable()
      }))
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      await assertFolderUsable(db, args.targetFolderId);
      assertFolderAccess(actx, args.targetFolderId, "write", "\u76EE\u6807\u6587\u4EF6\u5939");
      const folders2 = actx.folders;
      const results = [];
      let movedFiles = 0;
      let movedFolders = 0;
      const taken = await siblingNames(db, actx, args.targetFolderId);
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        if (!canWriteLevel(actx, folderAccess(actx, id).level)) {
          results.push({
            name: levelVisible(actx, folderAccess(actx, id).level) ? folder.name : "\uFF08\u65E0\u6743\u8BBF\u95EE\u7684\u6587\u4EF6\u5939\uFF09",
            kind: "folder",
            status: "skipped",
            reason: "\u534F\u4F5C\u8005\u6743\u9650\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\uFF0C\u4E0D\u80FD\u79FB\u52A8"
          });
          continue;
        }
        try {
          await assertFolderTreeWrite(ctx, actx, id);
        } catch {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u534F\u4F5C\u8005\u6743\u9650\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\uFF0C\u4E0D\u80FD\u79FB\u52A8"
          });
          continue;
        }
        if (folder.trashedAt !== null) {
          results.push({ name: folder.name, kind: "folder", status: "skipped", reason: "\u5728\u56DE\u6536\u7AD9\u91CC" });
          continue;
        }
        if (args.targetFolderId !== null && descendantIds(folders2, [id]).has(args.targetFolderId)) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u4E0D\u80FD\u79FB\u8FDB\u5B83\u81EA\u5DF1\u6216\u5B83\u7684\u5B50\u6587\u4EF6\u5939"
          });
          continue;
        }
        if (folder.parentId === args.targetFolderId) {
          results.push({ name: folder.name, kind: "folder", status: "skipped", reason: "\u5DF2\u7ECF\u5728\u8FD9\u4E2A\u4F4D\u7F6E" });
          continue;
        }
        if (taken.has(folder.name)) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u76EE\u6807\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u9879\uFF0C\u6CA1\u6709\u8986\u76D6"
          });
          continue;
        }
        await db.update(folders).set({ parentId: args.targetFolderId, updatedAt: new Date }).where(eq(folders.id, id));
        taken.add(folder.name);
        movedFolders += 1;
        results.push({ name: folder.name, kind: "folder", status: "moved", reason: null });
      }
      for (const id of args.fileIds) {
        const file = await getFile(db, id);
        if (!canWriteLevel(actx, fileAccess(actx, file).level)) {
          results.push({
            name: levelVisible(actx, fileAccess(actx, file).level) ? file.name : "\uFF08\u65E0\u6743\u8BBF\u95EE\u7684\u6587\u4EF6\uFF09",
            kind: "file",
            status: "skipped",
            reason: "\u534F\u4F5C\u8005\u6743\u9650\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\uFF0C\u4E0D\u80FD\u79FB\u52A8"
          });
          continue;
        }
        if (file.trashedAt !== null) {
          results.push({ name: file.name, kind: "file", status: "skipped", reason: "\u5728\u56DE\u6536\u7AD9\u91CC" });
          continue;
        }
        if (file.folderId === args.targetFolderId) {
          results.push({ name: file.name, kind: "file", status: "skipped", reason: "\u5DF2\u7ECF\u5728\u8FD9\u4E2A\u4F4D\u7F6E" });
          continue;
        }
        if (taken.has(file.name)) {
          results.push({
            name: file.name,
            kind: "file",
            status: "skipped",
            reason: "\u76EE\u6807\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u9879\uFF0C\u6CA1\u6709\u8986\u76D6"
          });
          continue;
        }
        await db.update(files).set({ folderId: args.targetFolderId, updatedAt: new Date }).where(eq(files.id, id));
        taken.add(file.name);
        movedFiles += 1;
        results.push({ name: file.name, kind: "file", status: "moved", reason: null });
      }
      ctx.invalidateQueries();
      return { movedFiles, movedFolders, results };
    }
  }),
  trashItems: defineAction({
    description: "\u628A\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\u79FB\u5165\u56DE\u6536\u7AD9\uFF08\u672A\u4F20\u5B8C\u7684\u4E0A\u4F20\u76F4\u63A5\u6E05\u7406\uFF09\uFF1B\u56DE\u6536\u7AD9\u91CC\u53EF\u6062\u590D\u6216\u5F7B\u5E95\u5220\u9664\u3002",
    request: object({
      fileIds: array(number2().int().positive()).max(1000),
      folderIds: array(number2().int().positive()).max(1000)
    }),
    response: object({ trashed: number2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        await assertFolderTreeWrite(ctx, actx, id);
      }
      const now = new Date;
      let trashed = 0;
      const purgeIds = [];
      for (const id of args.fileIds) {
        const file = await getFile(db, id);
        if (file.trashedAt !== null)
          continue;
        if (file.status === "uploading") {
          purgeIds.push(id);
        } else {
          await db.update(files).set({ trashedAt: now }).where(eq(files.id, id));
        }
        trashed += 1;
      }
      await purgeFiles(ctx, purgeIds);
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        if (folder.trashedAt !== null)
          continue;
        await db.update(folders).set({ trashedAt: now }).where(eq(folders.id, id));
        trashed += 1;
      }
      ctx.invalidateQueries();
      return { trashed };
    }
  }),
  listTrash: defineAction({
    description: "\u5217\u51FA\u56DE\u6536\u7AD9\u9876\u5C42\u7684\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\uFF08\u88AB\u5220\u6587\u4EF6\u5939\u5185\u90E8\u7684\u5185\u5BB9\u968F\u6587\u4EF6\u5939\u4E00\u8D77\u663E\u793A/\u6062\u590D\uFF09\u3002",
    request: object({}),
    response: object({ folders: array(folderDto), files: array(fileDto) }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const topFolders = folders2.filter((f) => f.trashedAt !== null && (f.parentId === null || !scope.has(f.parentId)) && levelVisible(actx, folderAccess(actx, f.id).level));
      const rows = await db.select().from(files).where(eq(files.status, "ready")).orderBy(asc(files.name));
      const topFiles = rows.filter((f) => f.trashedAt !== null && (f.folderId === null || !scope.has(f.folderId)) && levelVisible(actx, fileAccess(actx, f).level));
      const stats = await folderStatsMap(db, actx);
      return {
        folders: topFolders.map((f) => toFolderDto(actx, f, visibleFolderPath(actx, f.parentId), stats.get(f.id))),
        files: topFiles.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId)))
      };
    }
  }),
  restoreItems: defineAction({
    description: "\u4ECE\u56DE\u6536\u7AD9\u6062\u590D\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\uFF1B\u539F\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u65F6\u6062\u590D\u9879\u81EA\u52A8\u6539\u540D\u4E3A\u300C\u539F\u540D (\u5DF2\u6062\u590D)\u300D\u4E0D\u8986\u76D6\uFF0C\u5E76\u5728\u7ED3\u679C\u91CC\u9010\u4E2A\u8BF4\u660E\uFF1B\u539F\u6587\u4EF6\u5939\u8FD8\u5728\u56DE\u6536\u7AD9\u65F6\u6587\u4EF6\u6062\u590D\u5230\u6839\u76EE\u5F55\u3002",
    request: object({
      fileIds: array(number2().int().positive()).max(1000),
      folderIds: array(number2().int().positive()).max(1000)
    }),
    response: object({
      restored: number2(),
      renamed: array(object({ from: string2(), to: string2() }))
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        await assertFolderTreeWrite(ctx, actx, id);
      }
      let restored = 0;
      const renamed = [];
      for (const id of args.folderIds) {
        const folder = await getFolder(db, id);
        if (folder.trashedAt === null)
          continue;
        let parentId = folder.parentId;
        if (parentId !== null) {
          const foldersNow = await allFolders(db);
          const scopeNow = trashedFolderScope(foldersNow);
          if (scopeNow.has(parentId) || !foldersNow.some((f) => f.id === parentId)) {
            parentId = null;
          }
        }
        assertFolderAccess(actx, parentId, "write", "\u6062\u590D\u5230\u7684\u6587\u4EF6\u5939");
        const taken = await siblingNames(db, actx, parentId);
        const name = uniqueName(folder.name, taken, "\u5DF2\u6062\u590D");
        if (name !== folder.name)
          renamed.push({ from: folder.name, to: name });
        await db.update(folders).set({ trashedAt: null, parentId, name, updatedAt: new Date }).where(eq(folders.id, id));
        restored += 1;
      }
      const folders2 = await allFolders(db);
      const scope = trashedFolderScope(folders2);
      for (const id of args.fileIds) {
        const file = await getFile(db, id);
        if (file.trashedAt === null)
          continue;
        const folderId = file.folderId !== null && scope.has(file.folderId) ? null : file.folderId;
        assertFolderAccess(actx, folderId, "write", "\u6062\u590D\u5230\u7684\u6587\u4EF6\u5939");
        const taken = await siblingNames(db, actx, folderId);
        const name = uniqueName(file.name, taken, "\u5DF2\u6062\u590D");
        if (name !== file.name)
          renamed.push({ from: file.name, to: name });
        await db.update(files).set({ trashedAt: null, folderId, name }).where(eq(files.id, id));
        restored += 1;
      }
      ctx.invalidateQueries();
      return { restored, renamed };
    }
  }),
  purgeItems: defineAction({
    description: "\u5F7B\u5E95\u5220\u9664\u56DE\u6536\u7AD9\u91CC\u7684\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\uFF08\u542B\u5176\u5168\u90E8\u5185\u5BB9\u4E0E\u5206\u7247\uFF09\uFF0C\u4E0D\u53EF\u6062\u590D\u3002",
    request: object({
      fileIds: array(number2().int().positive()).max(1000),
      folderIds: array(number2().int().positive()).max(1000)
    }),
    response: object({ purgedFiles: number2(), purgedFolders: number2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      for (const id of args.fileIds) {
        assertFileAccess(actx, await getFile(db, id), "write");
      }
      for (const id of args.folderIds) {
        await assertFolderTreeWrite(ctx, actx, id);
      }
      const result = await purgeItemsInternal(ctx, args.fileIds, args.folderIds);
      ctx.invalidateQueries();
      return result;
    }
  }),
  purgeExpiredTrash: defineAction({
    description: "\u6E05\u7406\u56DE\u6536\u7AD9\u91CC\u5220\u9664\u8D85\u8FC7 30 \u5929\u7684\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\uFF08\u5F7B\u5E95\u5220\u9664\uFF0C\u4E0D\u53EF\u6062\u590D\uFF09\uFF1B30 \u5929\u5185\u7684\u4E00\u5F8B\u4E0D\u52A8\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u5220\u3002",
    request: object({}),
    response: object({ purgedFiles: number2(), purgedFolders: number2() }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const expiredFolders = folders2.filter((f) => f.trashedAt !== null && f.trashedAt.getTime() < cutoff && (f.parentId === null || !scope.has(f.parentId))).map((f) => f.id);
      const rows = await db.select().from(files);
      const expiredFiles = rows.filter((f) => f.trashedAt !== null && f.trashedAt.getTime() < cutoff && (f.folderId === null || !scope.has(f.folderId)) && canWriteLevel(actx, fileAccess(actx, f).level)).map((f) => f.id);
      const writableFolders = [];
      for (const id of expiredFolders) {
        try {
          await assertFolderTreeWrite(ctx, actx, id);
          writableFolders.push(id);
        } catch {}
      }
      const result = await purgeItemsInternal(ctx, expiredFiles, writableFolders);
      ctx.invalidateQueries();
      return result;
    }
  }),
  setFileNote: defineAction({
    description: "\u8BBE\u7F6E\u6216\u6E05\u7A7A\u4E00\u4E2A\u6587\u4EF6\u7684\u5907\u6CE8\uFF08\u2264500 \u5B57\uFF0C\u7A7A\u5B57\u7B26\u4E32\u6E05\u7A7A\uFF09\uFF1B\u9700\u5BF9\u8BE5\u6587\u4EF6\u6709\u5199\u6743\u9650\u3002\u5907\u6CE8\u5728\u5217\u8868/\u7F51\u683C\u663E\u793A\uFF0C\u641C\u7D22\u53EF\u6309\u5907\u6CE8\u547D\u4E2D\u3002",
    request: object({
      fileId: number2().int().positive(),
      note: string2().trim().max(MAX_NOTE_CHARS, `\u5907\u6CE8\u6700\u591A ${MAX_NOTE_CHARS} \u5B57`)
    }),
    response: object({ file: fileDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      const [row] = await db.update(files).set({ note: args.note }).where(eq(files.id, file.id)).returning();
      if (!row)
        throw new Error("\u4FDD\u5B58\u5907\u6CE8\u5931\u8D25\u3002");
      ctx.invalidateQueries();
      return { file: toFileDto(actx, row) };
    }
  }),
  saveTextFile: defineAction({
    description: "\u5728\u7EBF\u7F16\u8F91\u4FDD\u5B58\u6587\u672C\u6587\u4EF6\uFF08\u22642 MiB/100 \u4E07\u5B57\u7B26\uFF09\uFF1AbaseUpdatedAt \u987B\u4E0E\u6587\u4EF6\u5F53\u524D\u4FEE\u6539\u65F6\u95F4\u4E00\u81F4\uFF0C\u5426\u5219\u62A5\u51B2\u7A81\u62D2\u7EDD\u8986\u76D6\uFF1B\u4FDD\u5B58\u7EDF\u4E00\u5199 UTF-8\uFF08\u539F UTF-8 BOM \u4FDD\u7559 BOM\uFF09\u3002",
    request: object({
      fileId: number2().int().positive(),
      text: string2().max(MAX_EDIT_CHARS, `\u5728\u7EBF\u7F16\u8F91\u6700\u591A ${MAX_EDIT_CHARS} \u5B57\u7B26\uFF0C\u8BF7\u4E0B\u8F7D\u4FEE\u6539\u540E\u518D\u4E0A\u4F20`),
      baseUpdatedAt: string2().max(64),
      encoding: string2().max(32).default("")
    }),
    response: object({ file: fileDto, encoding: string2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status !== "ready")
        throw new Error("\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C\uFF0C\u4E0D\u80FD\u5728\u7EBF\u7F16\u8F91\u3002");
      if (file.trashedAt !== null)
        throw new Error("\u6587\u4EF6\u5728\u56DE\u6536\u7AD9\u91CC\uFF0C\u5148\u6062\u590D\u518D\u7F16\u8F91\u3002");
      if (!EDITABLE_TEXT_EXTS.has(extOf(file.name)) && !file.mime.startsWith("text/")) {
        throw new Error("\u8FD9\u4E2A\u7C7B\u578B\u4E0D\u652F\u6301\u5728\u7EBF\u7F16\u8F91\uFF08\u53EA\u652F\u6301\u6587\u672C\u6587\u4EF6\uFF09\u3002");
      }
      if (file.updatedAt.toISOString() !== args.baseUpdatedAt) {
        throw conflictError("\u4FDD\u5B58\u51B2\u7A81\uFF1A\u6587\u4EF6\u5DF2\u5728\u522B\u5904\u88AB\u4FEE\u6539\uFF0C\u4F60\u7684\u8349\u7A3F\u6CA1\u6709\u8986\u76D6\u539F\u6587\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u67E5\u770B\u6700\u65B0\u5185\u5BB9\uFF0C\u518D\u51B3\u5B9A\u662F\u5426\u91CD\u6539\u3002");
      }
      const body = new TextEncoder().encode(args.text);
      const keepBom = args.encoding.includes("BOM");
      const bytes = keepBom ? new Uint8Array([239, 187, 191, ...body]) : body;
      if (bytes.length > MAX_EDIT_BYTES) {
        throw new Error("\u7F16\u8F91\u540E\u8D85\u8FC7\u5728\u7EBF\u7F16\u8F91\u4E0A\u9650 2 MiB\uFF0C\u8BF7\u4E0B\u8F7D\u4FEE\u6539\u540E\u518D\u4E0A\u4F20\u3002");
      }
      const oldChunks = await db.select().from(chunks).where(eq(chunks.fileId, file.id));
      const oldBlobIds = [...new Set(oldChunks.map((c) => c.blobId))];
      const chunkCount = chunkCountFor(bytes.length);
      const newChunks = [];
      for (let idx = 0;idx < chunkCount; idx += 1) {
        const part = bytes.subarray(idx * CHUNK_SIZE, Math.min(bytes.length, (idx + 1) * CHUNK_SIZE));
        const hash = await sha256Hex(part);
        const blobId = await storeChunkBytes(db, part, hash);
        newChunks.push({ idx, blobId, size: part.length, sha256: hash });
      }
      await db.delete(chunks).where(eq(chunks.fileId, file.id));
      for (const c of newChunks) {
        await db.insert(chunks).values({ fileId: file.id, ...c });
      }
      const [row] = await db.update(files).set({ size: bytes.length, chunkCount, updatedAt: new Date }).where(eq(files.id, file.id)).returning();
      if (!row)
        throw new Error("\u4FDD\u5B58\u5931\u8D25\u3002");
      for (const blobId of oldBlobIds) {
        const [ref] = await db.select({ id: chunks.id }).from(chunks).where(eq(chunks.blobId, blobId)).limit(1);
        if (!ref)
          await db.delete(blobStore).where(eq(blobStore.id, blobId));
      }
      ctx.invalidateQueries();
      return { file: toFileDto(actx, row), encoding: keepBom ? "UTF-8 (BOM)" : "UTF-8" };
    }
  }),
  copyItems: defineAction({
    description: "\u628A\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\u590D\u5236\u5230\u76EE\u6807\u6587\u4EF6\u5939\uFF08null \u4E3A\u6839\u76EE\u5F55\uFF0C\u754C\u9762\u5148\u5F39\u6811\u5F62\u9009\u62E9\u5668\u786E\u8BA4\u76EE\u6807\u540E\u624D\u8C03\u7528\uFF09\uFF1B\u6587\u4EF6\u5939\u6574\u68F5\u590D\u5236\u4E14\u5171\u4EAB\u5206\u7247\u5B58\u50A8\uFF1B\u590D\u5236\u56DE\u539F\u4F4D\u7F6E\u81EA\u52A8\u52A0\u300C\u526F\u672C\u300D\u540E\u7F00\uFF0C\u76EE\u6807\u5DF2\u6709\u540C\u540D\u3001\u53EA\u8BFB/\u5DF2\u5173\u95ED\u3001\u5728\u56DE\u6536\u7AD9\u3001\u672A\u4F20\u5B8C\u6216\u590D\u5236\u8FDB\u81EA\u8EAB/\u5B50\u6587\u4EF6\u5939\u65F6\u8BE5\u9879\u8DF3\u8FC7\u4E0D\u8986\u76D6\uFF0C\u9010\u4E2A\u62A5\u544A copied/skipped \u4E0E\u539F\u56E0\u3002",
    request: object({
      fileIds: array(number2().int().positive()).max(1000),
      folderIds: array(number2().int().positive()).max(1000),
      targetFolderId: number2().int().positive().nullable()
    }),
    response: object({
      copiedFiles: number2(),
      copiedFolders: number2(),
      results: array(object({
        name: string2(),
        kind: _enum(["file", "folder"]),
        status: _enum(["copied", "skipped"]),
        reason: string2().nullable(),
        newName: string2().nullable()
      }))
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      await assertFolderUsable(db, args.targetFolderId);
      assertFolderAccess(actx, args.targetFolderId, "write", "\u76EE\u6807\u6587\u4EF6\u5939");
      const results = [];
      let copiedFiles = 0;
      let copiedFolders = 0;
      const taken = await siblingNames(db, actx, args.targetFolderId);
      const copiedScopes = [];
      const inCopiedScope = (folderId) => folderId !== null && copiedScopes.some((scope) => scope.has(folderId));
      for (const id of [...new Set(args.folderIds)]) {
        const folder = actx.byId.get(id);
        if (!folder) {
          results.push({
            name: "\uFF08\u4E0D\u5B58\u5728\u7684\u6587\u4EF6\u5939\uFF09",
            kind: "folder",
            status: "skipped",
            reason: "\u6587\u4EF6\u5939\u4E0D\u5B58\u5728\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5F7B\u5E95\u5220\u9664",
            newName: null
          });
          continue;
        }
        if (inCopiedScope(folder.parentId) || copiedScopes.some((scope) => scope.has(id))) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u5DF2\u968F\u4E0A\u7EA7\u6587\u4EF6\u5939\u4E00\u8D77\u590D\u5236",
            newName: null
          });
          continue;
        }
        if (!canWriteLevel(actx, folderAccess(actx, id).level)) {
          results.push({
            name: levelVisible(actx, folderAccess(actx, id).level) ? folder.name : "\uFF08\u65E0\u6743\u8BBF\u95EE\u7684\u6587\u4EF6\u5939\uFF09",
            kind: "folder",
            status: "skipped",
            reason: "\u534F\u4F5C\u8005\u6743\u9650\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\uFF0C\u4E0D\u80FD\u590D\u5236",
            newName: null
          });
          continue;
        }
        try {
          await assertFolderTreeWrite(ctx, actx, id);
        } catch {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u534F\u4F5C\u8005\u6743\u9650\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\uFF0C\u4E0D\u80FD\u590D\u5236",
            newName: null
          });
          continue;
        }
        if (folder.trashedAt !== null) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u5728\u56DE\u6536\u7AD9\u91CC\uFF0C\u5148\u6062\u590D\u518D\u590D\u5236",
            newName: null
          });
          continue;
        }
        if (args.targetFolderId !== null && descendantIds(actx.folders, [id]).has(args.targetFolderId)) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u4E0D\u80FD\u590D\u5236\u8FDB\u5B83\u81EA\u5DF1\u6216\u5B83\u7684\u5B50\u6587\u4EF6\u5939",
            newName: null
          });
          continue;
        }
        const liveScope = liveDescendantIds(actx.folders, id);
        const treeFiles = await db.select({
          folderId: files.folderId,
          status: files.status,
          trashedAt: files.trashedAt
        }).from(files);
        if (treeFiles.some((f) => f.folderId !== null && liveScope.has(f.folderId) && f.trashedAt === null && f.status !== "ready")) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u91CC\u9762\u6709\u8FD8\u6CA1\u4F20\u5B8C\u7684\u6587\u4EF6\uFF0C\u4F20\u5B8C\u518D\u590D\u5236",
            newName: null
          });
          continue;
        }
        let name = folder.name;
        if (folder.parentId === args.targetFolderId) {
          name = copyName(folder.name, taken, true);
        } else if (taken.has(folder.name)) {
          results.push({
            name: folder.name,
            kind: "folder",
            status: "skipped",
            reason: "\u76EE\u6807\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u9879\uFF0C\u6CA1\u6709\u8986\u76D6",
            newName: null
          });
          continue;
        }
        await copyFolderTree(ctx, actx, folder, args.targetFolderId, name);
        taken.add(name);
        copiedScopes.push(liveScope);
        copiedFolders += 1;
        results.push({
          name: folder.name,
          kind: "folder",
          status: "copied",
          reason: null,
          newName: name
        });
      }
      for (const id of [...new Set(args.fileIds)]) {
        const [src] = await db.select().from(files).where(eq(files.id, id)).limit(1);
        if (!src) {
          results.push({
            name: "\uFF08\u4E0D\u5B58\u5728\u7684\u6587\u4EF6\uFF09",
            kind: "file",
            status: "skipped",
            reason: "\u6587\u4EF6\u4E0D\u5B58\u5728\uFF0C\u53EF\u80FD\u5DF2\u88AB\u5F7B\u5E95\u5220\u9664",
            newName: null
          });
          continue;
        }
        if (inCopiedScope(src.folderId)) {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "\u5DF2\u968F\u4E0A\u7EA7\u6587\u4EF6\u5939\u4E00\u8D77\u590D\u5236",
            newName: null
          });
          continue;
        }
        if (!canWriteLevel(actx, fileAccess(actx, src).level) || !canWriteLevel(actx, folderAccess(actx, src.folderId).level)) {
          results.push({
            name: levelVisible(actx, fileAccess(actx, src).level) ? src.name : "\uFF08\u65E0\u6743\u8BBF\u95EE\u7684\u6587\u4EF6\uFF09",
            kind: "file",
            status: "skipped",
            reason: "\u534F\u4F5C\u8005\u6743\u9650\u53EA\u8BFB\u6216\u5DF2\u5173\u95ED\uFF0C\u4E0D\u80FD\u590D\u5236",
            newName: null
          });
          continue;
        }
        if (src.trashedAt !== null) {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "\u5728\u56DE\u6536\u7AD9\u91CC\uFF0C\u5148\u6062\u590D\u518D\u590D\u5236",
            newName: null
          });
          continue;
        }
        if (src.status !== "ready") {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C\uFF0C\u4E0D\u80FD\u590D\u5236",
            newName: null
          });
          continue;
        }
        let name = src.name;
        if (src.folderId === args.targetFolderId) {
          name = copyName(src.name, taken, false);
        } else if (taken.has(src.name)) {
          results.push({
            name: src.name,
            kind: "file",
            status: "skipped",
            reason: "\u76EE\u6807\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u9879\uFF0C\u6CA1\u6709\u8986\u76D6",
            newName: null
          });
          continue;
        }
        await insertFileCopy(db, src, args.targetFolderId, name, false);
        taken.add(name);
        copiedFiles += 1;
        results.push({
          name: src.name,
          kind: "file",
          status: "copied",
          reason: null,
          newName: name
        });
      }
      if (copiedFiles + copiedFolders > 0)
        ctx.invalidateQueries();
      return { copiedFiles, copiedFolders, results };
    }
  }),
  copyFile: defineAction({
    description: "\u590D\u5236\u4E00\u4E2A\u5DF2\u4F20\u5B8C\u7684\u6587\u4EF6\u5230\u76EE\u6807\u6587\u4EF6\u5939\uFF08targetFolderId \u7701\u7565\u65F6\u590D\u5236\u56DE\u539F\u4F4D\u7F6E\u5E76\u52A0\u300C\u526F\u672C\u300D\u540E\u7F00\uFF0Cnull \u4E3A\u6839\u76EE\u5F55\uFF1B\u5171\u4EAB\u5206\u7247\u5B58\u50A8\uFF0C\u4E0D\u5360\u53CC\u4EFD\u7A7A\u95F4\uFF09\u3002\u6279\u91CF\u6216\u6587\u4EF6\u5939\u590D\u5236\u7528 copyItems\u3002",
    request: object({
      fileId: number2().int().positive(),
      targetFolderId: number2().int().positive().nullable().optional()
    }),
    response: object({ file: fileDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const src = await getFile(db, args.fileId);
      const targetFolderId = args.targetFolderId === undefined ? src.folderId : args.targetFolderId;
      assertFileAccess(actx, src, "write");
      assertFolderAccess(actx, src.folderId, "write", "\u6587\u4EF6\u6240\u5728\u6587\u4EF6\u5939");
      await assertFolderUsable(db, targetFolderId);
      assertFolderAccess(actx, targetFolderId, "write", "\u76EE\u6807\u6587\u4EF6\u5939");
      if (src.status !== "ready")
        throw new Error("\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C\uFF0C\u4E0D\u80FD\u590D\u5236\u3002");
      if (src.trashedAt !== null && args.targetFolderId !== undefined) {
        throw new Error("\u6587\u4EF6\u5728\u56DE\u6536\u7AD9\u91CC\uFF0C\u5148\u6062\u590D\u518D\u590D\u5236\u3002");
      }
      const taken = await siblingNames(db, actx, targetFolderId);
      let name = src.name;
      if (targetFolderId === src.folderId) {
        name = copyName(src.name, taken, false);
      } else if (taken.has(src.name)) {
        throw conflictError("\u76EE\u6807\u4F4D\u7F6E\u5DF2\u6709\u540C\u540D\u9879\uFF0C\u6CA1\u6709\u8986\u76D6\u3002\u6362\u4E2A\u76EE\u6807\u6587\u4EF6\u5939\u518D\u8BD5\u3002");
      }
      const row = await insertFileCopy(db, src, targetFolderId, name, false);
      if (src.trashedAt !== null && args.targetFolderId === undefined) {
        await db.update(files).set({ trashedAt: src.trashedAt }).where(eq(files.id, row.id));
        row.trashedAt = src.trashedAt;
      }
      ctx.invalidateQueries();
      return { file: toFileDto(actx, row) };
    }
  }),
  initUpload: defineAction({
    description: "\u5F00\u59CB\u6216\u7EED\u4F20\u4E00\u4E2A\u5206\u7247\u4E0A\u4F20\uFF1A\u540C\u540D+\u540C\u5927\u5C0F\u7684\u5DF2\u4F20\u5B8C\u6587\u4EF6\u76F4\u63A5\u8FD4\u56DE skipped\uFF08\u53BB\u91CD\u81EA\u52A8\u8DF3\u8FC7\uFF09\uFF1B\u540C\u540D\u540C\u5927\u5C0F\u7684\u672A\u4F20\u5B8C\u4E0A\u4F20\u8FD4\u56DE\u5DF2\u6536\u5230\u7684\u5206\u7247\u5E8F\u53F7\u4F9B\u65AD\u70B9\u7EED\u4F20\u3002\u5355\u6587\u4EF6\u754C\u9762\u4E0A\u9650 2 GB\uFF0C\u5206\u7247 8 MiB\u3002",
    request: object({
      name: nameField,
      size: number2().int().min(0).max(MAX_FILE_SIZE),
      mime: string2().max(200).default("application/octet-stream"),
      folderId: number2().int().positive().nullable()
    }),
    response: object({
      status: _enum(["ok", "skipped"]),
      fileId: number2().nullable(),
      existingChunks: array(number2()),
      chunkSize: number2(),
      reason: string2().nullable()
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      await assertFolderUsable(db, args.folderId);
      assertFolderAccess(actx, args.folderId, "write", "\u76EE\u6807\u6587\u4EF6\u5939");
      const sameNameSize = await db.select().from(files).where(and(eq(files.name, args.name), eq(files.size, args.size)));
      const readyDup = sameNameSize.find((f) => f.status === "ready" && f.trashedAt === null && levelVisible(actx, fileAccess(actx, f).level));
      if (readyDup) {
        return {
          status: "skipped",
          fileId: null,
          existingChunks: [],
          chunkSize: CHUNK_SIZE,
          reason: `\u5DF2\u6709\u540C\u540D\u540C\u5927\u5C0F\u6587\u4EF6\uFF08${args.name}\uFF09\uFF0C\u81EA\u52A8\u8DF3\u8FC7`
        };
      }
      const resume = sameNameSize.find((f) => f.status === "uploading" && f.folderId === args.folderId && canWriteLevel(actx, fileAccess(actx, f).level));
      if (resume) {
        const existing = await db.select({ idx: chunks.idx }).from(chunks).where(eq(chunks.fileId, resume.id));
        return {
          status: "ok",
          fileId: resume.id,
          existingChunks: existing.map((c) => c.idx).sort((a, b) => a - b),
          chunkSize: CHUNK_SIZE,
          reason: null
        };
      }
      const [row] = await db.insert(files).values({
        name: args.name,
        folderId: args.folderId,
        size: args.size,
        mime: args.mime || "application/octet-stream",
        chunkCount: chunkCountFor(args.size),
        status: "uploading"
      }).returning();
      if (!row)
        throw new Error("\u521B\u5EFA\u4E0A\u4F20\u4EFB\u52A1\u5931\u8D25\u3002");
      ctx.invalidateQueries();
      return {
        status: "ok",
        fileId: row.id,
        existingChunks: [],
        chunkSize: CHUNK_SIZE,
        reason: null
      };
    }
  }),
  uploadChunk: defineAction({
    description: "\u4E0A\u4F20\u4E00\u4E2A 8 MiB \u5206\u7247\uFF08base64\uFF09\uFF0C\u670D\u52A1\u7AEF\u6821\u9A8C\u5927\u5C0F\u4E0E SHA-256 \u540E\u843D\u76D8\uFF1B\u91CD\u590D\u4F20\u540C\u4E00\u5206\u7247\u4F1A\u8986\u76D6\u3002",
    request: object({
      fileId: number2().int().positive(),
      idx: number2().int().min(0).max(255),
      sha256: string2().regex(/^[0-9a-f]{64}$/),
      dataBase64: string2().max(MAX_B64)
    }),
    response: object({ ok: boolean2(), receivedChunks: number2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status !== "uploading")
        throw new Error("\u8FD9\u4E2A\u6587\u4EF6\u5DF2\u4F20\u5B8C\u6216\u5DF2\u6E05\u7406\uFF0C\u4E0D\u80FD\u518D\u4F20\u5206\u7247\u3002");
      if (args.idx >= file.chunkCount)
        throw new Error("\u5206\u7247\u5E8F\u53F7\u8D85\u51FA\u6587\u4EF6\u5206\u7247\u603B\u6570\u3002");
      const bytes = b64ToBytes(args.dataBase64);
      const expected = expectedChunkSize(file, args.idx);
      if (bytes.length !== expected) {
        throw new Error(`\u5206\u7247\u5927\u5C0F\u4E0D\u7B26\uFF1A\u671F\u671B ${expected} \u5B57\u8282\uFF0C\u6536\u5230 ${bytes.length} \u5B57\u8282\u3002`);
      }
      const hash = await sha256Hex(bytes);
      if (hash !== args.sha256)
        throw new Error("\u5206\u7247 SHA-256 \u6821\u9A8C\u4E0D\u901A\u8FC7\uFF0C\u8BF7\u91CD\u4F20\u8FD9\u4E00\u7247\u3002");
      const blobId = await storeChunkBytes(db, bytes, hash);
      await db.delete(chunks).where(and(eq(chunks.fileId, file.id), eq(chunks.idx, args.idx)));
      await db.insert(chunks).values({
        fileId: file.id,
        idx: args.idx,
        blobId,
        size: bytes.length,
        sha256: hash
      });
      const received = await db.select({ idx: chunks.idx }).from(chunks).where(eq(chunks.fileId, file.id));
      return { ok: true, receivedChunks: received.length };
    }
  }),
  completeUpload: defineAction({
    description: "\u5206\u7247\u5168\u90E8\u4F20\u5B8C\u540E\u8C03\u7528\uFF1A\u6838\u5BF9\u5206\u7247\u6570\u91CF\u4E0E\u603B\u5927\u5C0F\uFF0C\u6807\u8BB0\u6587\u4EF6\u53EF\u7528\u3002",
    request: object({ fileId: number2().int().positive() }),
    response: object({ file: fileDto }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status === "ready")
        return { file: toFileDto(actx, file) };
      const chunkRows = await db.select().from(chunks).where(eq(chunks.fileId, file.id)).orderBy(asc(chunks.idx));
      if (chunkRows.length !== file.chunkCount) {
        throw new Error(`\u5206\u7247\u4E0D\u9F50\uFF1A\u5E94\u6709 ${file.chunkCount} \u7247\uFF0C\u5B9E\u9645 ${chunkRows.length} \u7247\u3002`);
      }
      let total = 0;
      for (const c of chunkRows) {
        if (c.size !== expectedChunkSize(file, c.idx)) {
          throw new Error(`\u5206\u7247 ${c.idx + 1} \u5927\u5C0F\u4E0D\u7B26\uFF0C\u65E0\u6CD5\u5B8C\u6210\u4E0A\u4F20\u3002`);
        }
        total += c.size;
      }
      if (total !== file.size)
        throw new Error("\u5206\u7247\u603B\u5927\u5C0F\u4E0E\u6587\u4EF6\u5927\u5C0F\u4E0D\u7B26\uFF0C\u65E0\u6CD5\u5B8C\u6210\u4E0A\u4F20\u3002");
      const [row] = await db.update(files).set({ status: "ready", updatedAt: new Date }).where(eq(files.id, file.id)).returning();
      if (!row)
        throw new Error("\u5B8C\u6210\u4E0A\u4F20\u5931\u8D25\u3002");
      ctx.invalidateQueries();
      return { file: toFileDto(actx, row) };
    }
  }),
  abortUpload: defineAction({
    description: "\u653E\u5F03\u4E00\u4E2A\u672A\u4F20\u5B8C\u7684\u4E0A\u4F20\uFF0C\u6E05\u7406\u5176\u5DF2\u4F20\u5206\u7247\u4E0E\u8BB0\u5F55\u3002",
    request: object({ fileId: number2().int().positive() }),
    response: object({ ok: boolean2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "write");
      if (file.status !== "uploading")
        throw new Error("\u6587\u4EF6\u5DF2\u4F20\u5B8C\uFF0C\u4E0D\u80FD\u6309\u653E\u5F03\u4E0A\u4F20\u6E05\u7406\uFF1B\u8BF7\u79FB\u5165\u56DE\u6536\u7AD9\u3002");
      await purgeFiles(ctx, [file.id]);
      ctx.invalidateQueries();
      return { ok: true };
    }
  }),
  directUpload: defineAction({
    description: "\u5C0F\u6587\u4EF6\uFF08\u22648 MiB\uFF09\u76F4\u4F20\uFF0C\u4E00\u6B21\u4F20\u5B8C\uFF1B\u540C\u540D+\u540C\u5927\u5C0F\u5DF2\u5B58\u5728\u65F6\u8FD4\u56DE skipped \u81EA\u52A8\u8DF3\u8FC7\u3002\u5931\u8D25\u65F6\u5BA2\u6237\u7AEF\u81EA\u52A8\u6539\u8D70\u5206\u7247\u4E0A\u4F20\u3002",
    request: object({
      name: nameField,
      size: number2().int().min(0).max(CHUNK_SIZE),
      mime: string2().max(200).default("application/octet-stream"),
      folderId: number2().int().positive().nullable(),
      sha256: string2().regex(/^[0-9a-f]{64}$/),
      dataBase64: string2().max(MAX_B64)
    }),
    response: object({
      status: _enum(["ok", "skipped"]),
      fileId: number2().nullable(),
      reason: string2().nullable()
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      await assertFolderUsable(db, args.folderId);
      assertFolderAccess(actx, args.folderId, "write", "\u76EE\u6807\u6587\u4EF6\u5939");
      const sameNameSize = await db.select().from(files).where(and(eq(files.name, args.name), eq(files.size, args.size)));
      if (sameNameSize.some((f) => f.status === "ready" && f.trashedAt === null && levelVisible(actx, fileAccess(actx, f).level))) {
        return {
          status: "skipped",
          fileId: null,
          reason: `\u5DF2\u6709\u540C\u540D\u540C\u5927\u5C0F\u6587\u4EF6\uFF08${args.name}\uFF09\uFF0C\u81EA\u52A8\u8DF3\u8FC7`
        };
      }
      const bytes = b64ToBytes(args.dataBase64);
      if (bytes.length !== args.size) {
        throw new Error(`\u6587\u4EF6\u5927\u5C0F\u4E0D\u7B26\uFF1A\u58F0\u660E ${args.size} \u5B57\u8282\uFF0C\u6536\u5230 ${bytes.length} \u5B57\u8282\u3002`);
      }
      const hash = await sha256Hex(bytes);
      if (hash !== args.sha256)
        throw new Error("\u6587\u4EF6 SHA-256 \u6821\u9A8C\u4E0D\u901A\u8FC7\uFF0C\u8BF7\u91CD\u8BD5\u3002");
      const [row] = await db.insert(files).values({
        name: args.name,
        folderId: args.folderId,
        size: args.size,
        mime: args.mime || "application/octet-stream",
        chunkCount: 1,
        status: "uploading"
      }).returning();
      if (!row)
        throw new Error("\u521B\u5EFA\u6587\u4EF6\u8BB0\u5F55\u5931\u8D25\u3002");
      try {
        const blobId = await storeChunkBytes(db, bytes, hash);
        await db.insert(chunks).values({
          fileId: row.id,
          idx: 0,
          blobId,
          size: bytes.length,
          sha256: hash
        });
        await db.update(files).set({ status: "ready", updatedAt: new Date }).where(eq(files.id, row.id));
      } catch (err) {
        await purgeFiles(ctx, [row.id]).catch(() => {
          return;
        });
        throw err;
      }
      ctx.invalidateQueries();
      return { status: "ok", fileId: row.id, reason: null };
    }
  }),
  getFileMeta: defineAction({
    description: "\u53D6\u6587\u4EF6\u5143\u6570\u636E\u4E0E\u6BCF\u4E2A\u5206\u7247\u7684\u5927\u5C0F/SHA-256\uFF0C\u4F9B\u4E0B\u8F7D\u65F6\u6309\u5E8F\u62FC\u56DE\u5E76\u9010\u7247\u6821\u9A8C\u5B8C\u6574\u6027\u3002",
    request: object({ fileId: number2().int().positive() }),
    response: object({
      file: fileDto,
      chunks: array(object({ idx: number2(), size: number2(), sha256: string2() }))
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready")
        throw new Error("\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C\u3002");
      const chunkRows = await db.select().from(chunks).where(eq(chunks.fileId, file.id)).orderBy(asc(chunks.idx));
      return {
        file: toFileDto(actx, file),
        chunks: chunkRows.map((c) => ({ idx: c.idx, size: c.size, sha256: c.sha256 }))
      };
    }
  }),
  downloadChunk: defineAction({
    description: "\u6309\u5E8F\u53F7\u4E0B\u8F7D\u4E00\u4E2A\u5206\u7247\uFF08base64\uFF09\uFF0C\u670D\u52A1\u7AEF\u5148\u6821\u9A8C SHA-256 \u518D\u8FD4\u56DE\uFF0C\u62FC\u56DE\u5373\u5B8C\u6574\u6587\u4EF6\u3002",
    request: object({
      fileId: number2().int().positive(),
      idx: number2().int().min(0).max(255)
    }),
    response: object({ idx: number2(), size: number2(), sha256: string2(), dataBase64: string2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready")
        throw new Error("\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C\u3002");
      const [chunk] = await db.select().from(chunks).where(and(eq(chunks.fileId, file.id), eq(chunks.idx, args.idx))).limit(1);
      if (!chunk)
        throw new Error(`\u5206\u7247 ${args.idx + 1} \u4E0D\u5B58\u5728\uFF0C\u6587\u4EF6\u4E0D\u5B8C\u6574\u3002`);
      const bytes = await fetchChunkBytes(ctx, chunk);
      const hash = await sha256Hex(bytes);
      if (hash !== chunk.sha256) {
        throw new Error(`\u5206\u7247 ${args.idx + 1} \u5B8C\u6574\u6027\u6821\u9A8C\u5931\u8D25\uFF0C\u5B58\u50A8\u5185\u5BB9\u5DF2\u635F\u574F\u3002`);
      }
      return {
        idx: chunk.idx,
        size: chunk.size,
        sha256: chunk.sha256,
        dataBase64: bytesToB64(bytes)
      };
    }
  }),
  getBlobUrl: defineAction({
    description: "\u9884\u89C8\u5730\u5740\uFF1A\u5206\u7247\u5B58 DB \u65E0\u76F4\u8FBE URL\uFF0C\u6052\u8FD4\u56DE null\uFF0C\u5BA2\u6237\u7AEF\u7528 downloadChunk \u62FC\u56DE\u540E\u5185\u5D4C\u9884\u89C8\u56FE\u7247/PDF\u3002",
    request: object({ fileId: number2().int().positive() }),
    response: object({ url: string2().nullable(), mime: string2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready")
        throw new Error("\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C\u3002");
      return { url: null, mime: file.mime };
    }
  }),
  getFileText: defineAction({
    description: "\u52A9\u624B\u5206\u9875\u8BFB\u6587\u672C\u6587\u4EF6\uFF1A\u6309\u6587\u4EF6 id \u4E0E\u5B57\u7B26 offset/limit \u8BFB\u53D6\uFF0C\u5355\u6B21\u6700\u591A 20000 \u5B57\u7B26\uFF0CUTF-8/GB18030 \u81EA\u52A8\u8BC6\u522B\u7F16\u7801\uFF08GBK \u5C0F\u8BF4\u4E0D\u4E71\u7801\uFF09\u3002\u8FD4\u56DE nextOffset \u4E3A null \u8868\u793A\u8BFB\u5B8C\u3002",
    request: object({
      fileId: number2().int().positive(),
      offset: number2().int().min(0).default(0),
      limit: number2().int().min(1).max(20000).default(20000)
    }),
    response: object({
      name: string2(),
      text: string2(),
      offset: number2(),
      nextOffset: number2().nullable(),
      totalChars: number2(),
      encoding: string2(),
      updatedAt: string2(),
      canWrite: boolean2()
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      if (file.status !== "ready")
        throw new Error("\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C\u3002");
      if (file.size > MAX_TEXT_BYTES) {
        throw new Error("\u6587\u4EF6\u8D85\u8FC7 128 MiB\uFF0C\u6587\u672C\u5206\u9875\u8BFB\u53D6\u4E0D\u652F\u6301\uFF0C\u8BF7\u5148\u4E0B\u8F7D\u3002");
      }
      const chunkRows = await db.select().from(chunks).where(eq(chunks.fileId, file.id)).orderBy(asc(chunks.idx));
      if (chunkRows.length !== file.chunkCount)
        throw new Error("\u6587\u4EF6\u5206\u7247\u4E0D\u9F50\uFF0C\u65E0\u6CD5\u8BFB\u53D6\u3002");
      const bytes = new Uint8Array(file.size);
      let pos = 0;
      for (const chunk of chunkRows) {
        const part = await fetchChunkBytes(ctx, chunk);
        bytes.set(part, pos);
        pos += part.length;
      }
      const { text, encoding } = decodeText(bytes);
      const limit = Math.min(args.limit, 20000);
      const slice = text.slice(args.offset, args.offset + limit);
      const next = args.offset + slice.length;
      return {
        name: file.name,
        text: slice,
        offset: args.offset,
        nextOffset: next < text.length ? next : null,
        totalChars: text.length,
        encoding,
        updatedAt: file.updatedAt.toISOString(),
        canWrite: canWriteLevel(actx, fileAccess(actx, file).level)
      };
    }
  }),
  listDescendants: defineAction({
    description: "\u5C55\u5F00\u9009\u4E2D\u7684\u6587\u4EF6\u4E0E\u6587\u4EF6\u5939\u4E3A\u5168\u90E8\u5DF2\u4F20\u5B8C\u6587\u4EF6\u6E05\u5355\uFF0C\u8DEF\u5F84\u4EE5\u6240\u9009\u6587\u4EF6\u5939\u4E3A\u6839\u4FDD\u7559\u76EE\u5F55\u7ED3\u6784\uFF0C\u5E76\u8FD4\u56DE\u76EE\u5F55\u6E05\u5355\uFF08\u542B\u7A7A\u6587\u4EF6\u5939\uFF09\u4E0E\u603B\u5927\u5C0F\uFF0C\u4F9B\u6253\u5305 ZIP \u4E0B\u8F7D\uFF08\u5BA2\u6237\u7AEF\u636E\u603B\u5927\u5C0F\u62E6\u622A\u8D85 512 MB\uFF09\u4E0E\u5B8C\u6574\u6027\u68C0\u67E5\u3002",
    request: object({
      fileIds: array(number2().int().positive()).max(1000),
      folderIds: array(number2().int().positive()).max(1000)
    }),
    response: object({
      files: array(fileDto),
      directories: array(string2()),
      totalSize: number2()
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const roots = new Set(args.folderIds);
      const folderScope = descendantIds(folders2, args.folderIds);
      const relativeFolderPath = (folderId) => {
        const chain = [];
        let cur = actx.byId.get(folderId);
        const guard = new Set;
        while (cur && !guard.has(cur.id)) {
          guard.add(cur.id);
          chain.unshift(cur);
          cur = cur.parentId !== null ? actx.byId.get(cur.parentId) : undefined;
        }
        let start = chain.findIndex((f) => roots.has(f.id));
        if (start < 0)
          start = 0;
        return chain.slice(start).map((f) => levelVisible(actx, folderAccess(actx, f.id).level) ? f.name : "\u2026").join("/");
      };
      const rows = await db.select().from(files).where(and(eq(files.status, "ready"), isNull(files.trashedAt))).orderBy(asc(files.name));
      const wanted = new Set(args.fileIds);
      const result = [];
      let totalSize = 0;
      for (const f of rows) {
        if (f.folderId !== null && scope.has(f.folderId))
          continue;
        if (!levelVisible(actx, fileAccess(actx, f).level))
          continue;
        if (wanted.has(f.id)) {
          result.push(toFileDto(actx, f, safeZipPath(f.name, `file-${f.id}`)));
          totalSize += f.size;
        } else if (f.folderId !== null && folderScope.has(f.folderId)) {
          result.push(toFileDto(actx, f, safeZipPath(`${relativeFolderPath(f.folderId)}/${f.name}`, `file-${f.id}`)));
          totalSize += f.size;
        }
      }
      result.sort((a, b) => (a.path ?? a.name) < (b.path ?? b.name) ? -1 : 1);
      const directories = [
        ...new Set([...folderScope].filter((id) => !scope.has(id)).filter((id) => levelVisible(actx, folderAccess(actx, id).level)).map((id) => safeZipPath(relativeFolderPath(id), `folder-${id}`)))
      ].sort();
      return { files: result, directories, totalSize };
    }
  }),
  integrityCheck: defineAction({
    description: "\u9010\u7247\u6821\u9A8C\u4E00\u4E2A\u6587\u4EF6\u7684\u5B8C\u6574\u6027\uFF08\u5927\u5C0F + SHA-256\uFF09\uFF0C\u62A5\u544A\u662F\u5426\u5B8C\u597D\u4E0E\u5931\u8D25\u539F\u56E0\u3002",
    request: object({ fileId: number2().int().positive() }),
    response: object({
      fileId: number2(),
      name: string2(),
      ok: boolean2(),
      checkedChunks: number2(),
      totalChunks: number2(),
      detail: string2()
    }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const file = await getFile(db, args.fileId);
      assertFileAccess(actx, file, "read");
      const base = { fileId: file.id, name: file.name, totalChunks: file.chunkCount };
      if (file.status !== "ready") {
        return { ...base, ok: false, checkedChunks: 0, detail: "\u6587\u4EF6\u8FD8\u6CA1\u4F20\u5B8C" };
      }
      const chunkRows = await db.select().from(chunks).where(eq(chunks.fileId, file.id)).orderBy(asc(chunks.idx));
      if (chunkRows.length !== file.chunkCount) {
        return {
          ...base,
          ok: false,
          checkedChunks: chunkRows.length,
          detail: `\u5206\u7247\u7F3A\u5931\uFF1A\u5E94\u6709 ${file.chunkCount} \u7247\uFF0C\u5B9E\u9645 ${chunkRows.length} \u7247`
        };
      }
      let checked = 0;
      for (const chunk of chunkRows) {
        try {
          const bytes = await fetchChunkBytes(ctx, chunk);
          const hash = await sha256Hex(bytes);
          if (hash !== chunk.sha256) {
            return { ...base, ok: false, checkedChunks: checked, detail: `\u5206\u7247 ${chunk.idx + 1} SHA-256 \u4E0D\u7B26` };
          }
          checked += 1;
        } catch (err) {
          return {
            ...base,
            ok: false,
            checkedChunks: checked,
            detail: err instanceof Error ? err.message : "\u6821\u9A8C\u51FA\u9519"
          };
        }
      }
      return { ...base, ok: true, checkedChunks: checked, detail: "\u5B8C\u597D" };
    }
  }),
  capacity: defineAction({
    description: "\u5BB9\u91CF\u9762\u677F\u6570\u636E\uFF1A\u5B9E\u6D4B\u5DF2\u7528\u7A7A\u95F4\uFF08\u6309\u5B9E\u9645\u5B58\u50A8\u5206\u7247\u53BB\u91CD\u8BA1\u7B97\uFF09\u3001\u6587\u4EF6\u6570\u3001\u56DE\u6536\u7AD9\u5360\u7528\uFF1B\u603B\u914D\u989D\u5E73\u53F0\u672A\u516C\u5E03\uFF0CquotaKnown \u4E3A false\uFF0C\u4E0D\u7F16\u6570\u5B57\u3002",
    request: object({}),
    response: object({
      usedBytes: number2(),
      logicalBytes: number2(),
      fileCount: number2(),
      folderCount: number2(),
      trashFileCount: number2(),
      trashBytes: number2(),
      uploadingCount: number2(),
      quotaKnown: boolean2(),
      maxFileSize: number2(),
      chunkSize: number2(),
      trashExpiredCount: number2(),
      byType: array(object({
        category: _enum(["skill", "doc", "image", "archive", "other"]),
        count: number2(),
        bytes: number2()
      })),
      largestFiles: array(fileDto)
    }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const allFileRows = await db.select().from(files);
      const fileRows = allFileRows.filter((f) => levelVisible(actx, fileAccess(actx, f).level));
      const visibleFileIds = new Set(fileRows.map((f) => f.id));
      const chunkRows = await db.select().from(chunks);
      const distinct = new Map;
      for (const c of chunkRows) {
        if (!visibleFileIds.has(c.fileId))
          continue;
        if (!distinct.has(c.blobId))
          distinct.set(c.blobId, c.size);
      }
      const usedBytes = [...distinct.values()].reduce((a, b) => a + b, 0);
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const ready = fileRows.filter((f) => f.status === "ready");
      const inTrash = (f) => f.trashedAt !== null || f.folderId !== null && scope.has(f.folderId);
      const trashFiles = ready.filter(inTrash);
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      let trashExpiredCount = trashFiles.filter((f) => f.trashedAt !== null && f.trashedAt.getTime() < cutoff && canWriteLevel(actx, fileAccess(actx, f).level)).length;
      for (const f of folders2) {
        if (f.trashedAt === null || f.trashedAt.getTime() >= cutoff)
          continue;
        try {
          await assertFolderTreeWrite(ctx, actx, f.id);
          trashExpiredCount += 1;
        } catch {}
      }
      const live = ready.filter((f) => !inTrash(f));
      const byTypeMap = new Map;
      for (const f of live) {
        const cat = categoryOf(f.name, f.mime);
        const cur = byTypeMap.get(cat) ?? { count: 0, bytes: 0 };
        cur.count += 1;
        cur.bytes += f.size;
        byTypeMap.set(cat, cur);
      }
      const byType = ["skill", "doc", "image", "archive", "other"].map((category) => ({
        category,
        count: byTypeMap.get(category)?.count ?? 0,
        bytes: byTypeMap.get(category)?.bytes ?? 0
      }));
      const largestFiles = [...live].sort((a, b) => b.size - a.size).slice(0, 10).map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId)));
      return {
        usedBytes,
        logicalBytes: ready.reduce((a, f) => a + f.size, 0),
        fileCount: ready.filter((f) => !inTrash(f)).length,
        folderCount: folders2.filter((f) => !scope.has(f.id) && levelVisible(actx, folderAccess(actx, f.id).level)).length,
        trashFileCount: trashFiles.length,
        trashBytes: trashFiles.reduce((a, f) => a + f.size, 0),
        uploadingCount: fileRows.filter((f) => f.status === "uploading").length,
        quotaKnown: false,
        maxFileSize: MAX_FILE_SIZE,
        chunkSize: CHUNK_SIZE,
        trashExpiredCount,
        byType,
        largestFiles
      };
    }
  }),
  duplicates: defineAction({
    description: "\u5217\u51FA\u540C\u540D+\u540C\u5927\u5C0F\u7684\u91CD\u590D\u6587\u4EF6\u7EC4\uFF08\u672A\u5220\u9664\u3001\u5DF2\u4F20\u5B8C\uFF09\uFF0C\u4F9B\u5B58\u50A8\u7A7A\u95F4\u9875\u6279\u91CF\u6E05\u7406\u3002",
    request: object({}),
    response: object({
      groups: array(object({ name: string2(), size: number2(), files: array(fileDto) }))
    }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const rows = await db.select().from(files).where(and(eq(files.status, "ready"), isNull(files.trashedAt))).orderBy(asc(files.createdAt));
      const map = new Map;
      for (const f of rows) {
        if (f.folderId !== null && scope.has(f.folderId))
          continue;
        if (!levelVisible(actx, fileAccess(actx, f).level))
          continue;
        const key = `${f.name}
${f.size}`;
        const arr = map.get(key) ?? [];
        arr.push(f);
        map.set(key, arr);
      }
      const groups = [...map.values()].filter((arr) => arr.length > 1).map((arr) => {
        const first = arr[0];
        return {
          name: first.name,
          size: first.size,
          files: arr.map((f) => toFileDto(actx, f, visibleFolderPath(actx, f.folderId)))
        };
      });
      return { groups };
    }
  }),
  dedupeCleanup: defineAction({
    description: "\u6279\u91CF\u6E05\u7406\u91CD\u590D\u6587\u4EF6\uFF1A\u6BCF\u7EC4\u540C\u540D+\u540C\u5927\u5C0F\u4FDD\u7559\u6700\u65E7\u6216\u6700\u65B0\u4E00\u4EFD\uFF0C\u5176\u4F59\u79FB\u5165\u56DE\u6536\u7AD9\uFF08\u53EF\u6062\u590D\uFF09\u3002",
    request: object({ keep: _enum(["oldest", "newest"]) }),
    response: object({ trashed: number2(), groups: number2() }),
    async handler(ctx, args) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const folders2 = actx.folders;
      const scope = trashedFolderScope(folders2);
      const rows = await db.select().from(files).where(and(eq(files.status, "ready"), isNull(files.trashedAt))).orderBy(asc(files.createdAt), asc(files.id));
      const map = new Map;
      for (const f of rows) {
        if (f.folderId !== null && scope.has(f.folderId))
          continue;
        if (!levelVisible(actx, fileAccess(actx, f).level))
          continue;
        const key = `${f.name}
${f.size}`;
        const arr = map.get(key) ?? [];
        arr.push(f);
        map.set(key, arr);
      }
      const now = new Date;
      let trashed = 0;
      let groups = 0;
      for (const arr of map.values()) {
        if (arr.length < 2)
          continue;
        const keepRow = args.keep === "oldest" ? arr[0] : arr[arr.length - 1];
        let groupTrashed = 0;
        for (const f of arr) {
          if (keepRow && f.id === keepRow.id)
            continue;
          if (!canWriteLevel(actx, fileAccess(actx, f).level))
            continue;
          await db.update(files).set({ trashedAt: now }).where(eq(files.id, f.id));
          trashed += 1;
          groupTrashed += 1;
        }
        if (groupTrashed > 0)
          groups += 1;
      }
      ctx.invalidateQueries();
      return { trashed, groups };
    }
  }),
  getAccessSettings: defineAction({
    description: "\u8BFB\u53D6\u5168\u5C40\u534F\u4F5C\u8005\u6743\u9650\u5F00\u5173\u5F53\u524D\u72B6\u6001\uFF08full \u5168\u8BFB\u5199/readonly \u53EA\u8BFB/off \u5173\u95ED\uFF09\u3001\u5F53\u524D\u8C03\u7528\u8005\u80FD\u5426\u4FEE\u6539\u3001\u6309\u5168\u5C40\u5F00\u5173\u80FD\u5426\u5199\uFF08\u6839\u76EE\u5F55\u53E3\u5F84\uFF1B\u5355\u72EC\u8BBE\u7F6E\u7684\u6587\u4EF6\u5939/\u6587\u4EF6\u4EE5\u5404\u81EA\u751F\u6548\u6743\u9650\u4E3A\u51C6\uFF09\uFF0C\u4EE5\u53CA\u662F\u5426\u6709\u5355\u72EC\u5F00\u653E\u7684\u6587\u4EF6\u5939/\u6587\u4EF6\u3002",
    request: object({}),
    response: object({
      collaboratorAccess: _enum(["full", "readonly", "off"]),
      canManage: boolean2(),
      canWrite: boolean2(),
      hasOpenOverrides: boolean2()
    }),
    async handler(ctx) {
      const actx = await accessContext(ctx);
      const db = ctx.db();
      const openFiles = await db.select({ id: files.id }).from(files).where(inArray(files.collaboratorAccess, ["full", "readonly"])).limit(1);
      const hasOpenOverrides = openFiles.length > 0 || actx.folders.some((f) => f.collaboratorAccess === "full" || f.collaboratorAccess === "readonly");
      return {
        collaboratorAccess: actx.global,
        canManage: actx.isOwner,
        canWrite: canWriteLevel(actx, actx.global),
        hasOpenOverrides
      };
    }
  }),
  setAccessSettings: defineAction({
    description: "\u4E3B\u4EBA\u8BBE\u7F6E\u5168\u5C40\u534F\u4F5C\u8005\u6743\u9650\u5F00\u5173\uFF1Afull \u5168\u8BFB\u5199\uFF08\u6309\u5E73\u53F0\u89D2\u8272\uFF09\u3001readonly \u53EA\u8BFB\u3001off \u5173\u95ED\uFF1B\u672A\u5355\u72EC\u8BBE\u7F6E\u7684\u6587\u4EF6\u5939/\u6587\u4EF6\u8DDF\u968F\u5B83\uFF0C\u5355\u72EC\u8BBE\u7F6E\u4F18\u5148\u4E8E\u5B83\u3002\u4FDD\u5B58\u540E\u7ACB\u5373\u751F\u6548\u3002",
    request: object({
      collaboratorAccess: _enum(["full", "readonly", "off"])
    }),
    response: object({
      collaboratorAccess: _enum(["full", "readonly", "off"]),
      canManage: boolean2(),
      canWrite: boolean2(),
      hasOpenOverrides: boolean2()
    }),
    async handler(ctx, args) {
      const viewer = ctx.viewer;
      if (!viewer?.isOwner) {
        throw forbiddenError("\u65E0\u6743\u4FEE\u6539\uFF1A\u534F\u4F5C\u8005\u6743\u9650\u53EA\u80FD\u7531\u4E3B\u4EBA\u8BBE\u7F6E\u3002");
      }
      const db = ctx.db();
      await db.insert(settings).values({
        id: 1,
        collaboratorAccess: args.collaboratorAccess,
        updatedAt: new Date
      }).onConflictDoUpdate({
        target: settings.id,
        set: { collaboratorAccess: args.collaboratorAccess, updatedAt: new Date }
      });
      ctx.invalidateQueries();
      const folders2 = await allFolders(db);
      const openFiles = await db.select({ id: files.id }).from(files).where(inArray(files.collaboratorAccess, ["full", "readonly"])).limit(1);
      return {
        collaboratorAccess: args.collaboratorAccess,
        canManage: true,
        canWrite: true,
        hasOpenOverrides: openFiles.length > 0 || folders2.some((f) => f.collaboratorAccess === "full" || f.collaboratorAccess === "readonly")
      };
    }
  }),
  setItemAccess: defineAction({
    description: "\u4E3B\u4EBA\u7ED9\u5355\u4E2A\u6587\u4EF6\u5939\u6216\u6587\u4EF6\u5355\u72EC\u8BBE\u7F6E\u534F\u4F5C\u8005\u6743\u9650\uFF08fileId \u4E0E folderId \u4E8C\u9009\u4E00\uFF09\uFF1Ainherit \u8DDF\u968F\u4E0A\u7EA7\uFF08\u5B50\u6587\u4EF6\u5939\u8DDF\u968F\u7236\u6587\u4EF6\u5939\u3001\u6587\u4EF6\u8DDF\u968F\u6240\u5728\u6587\u4EF6\u5939\u3001\u9876\u5C42\u8DDF\u968F\u5168\u5C40\u5F00\u5173\uFF09\uFF0Cfull \u5168\u8BFB\u5199\uFF0Creadonly \u53EA\u8BFB\uFF0Coff \u5173\u95ED\uFF08\u534F\u4F5C\u8005\u770B\u4E0D\u5230\u4E5F\u6253\u4E0D\u5F00\uFF09\uFF1B\u5355\u72EC\u8BBE\u7F6E\u4F18\u5148\u4E8E\u7236\u6587\u4EF6\u5939\u4E0E\u5168\u5C40\u5F00\u5173\uFF0C\u53EA\u6709\u4E3B\u4EBA\u80FD\u6539\u3002",
    request: object({
      fileId: number2().int().positive().nullable(),
      folderId: number2().int().positive().nullable(),
      collaboratorAccess: _enum(["inherit", "full", "readonly", "off"])
    }),
    response: object({
      collaboratorAccess: _enum(["inherit", "full", "readonly", "off"]),
      effectiveAccess: _enum(["full", "readonly", "off"]),
      effectiveSource: _enum(["self", "folder", "global"])
    }),
    async handler(ctx, args) {
      if (!ctx.viewer?.isOwner) {
        throw forbiddenError("\u65E0\u6743\u4FEE\u6539\uFF1A\u6587\u4EF6\u5939\u4E0E\u6587\u4EF6\u7684\u534F\u4F5C\u8005\u6743\u9650\u53EA\u80FD\u7531\u4E3B\u4EBA\u8BBE\u7F6E\u3002");
      }
      if (args.fileId === null === (args.folderId === null)) {
        throw new Error("\u6CA1\u6709\u6307\u5B9A\u8981\u8BBE\u7F6E\u6743\u9650\u7684\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u3002");
      }
      const db = ctx.db();
      const setting = args.collaboratorAccess;
      const value = setting === "inherit" ? null : setting;
      if (args.fileId !== null) {
        await getFile(db, args.fileId);
        await db.update(files).set({ collaboratorAccess: value }).where(eq(files.id, args.fileId));
      } else if (args.folderId !== null) {
        await getFolder(db, args.folderId);
        await db.update(folders).set({ collaboratorAccess: value }).where(eq(folders.id, args.folderId));
      }
      ctx.invalidateQueries();
      const actx = await accessContext(ctx);
      const eff = args.fileId !== null ? fileAccess(actx, await getFile(db, args.fileId)) : folderAccess(actx, args.folderId);
      return {
        collaboratorAccess: args.collaboratorAccess,
        effectiveAccess: eff.level,
        effectiveSource: eff.source
      };
    }
  })
};
export {
  Actions,
  categoryOf
};
