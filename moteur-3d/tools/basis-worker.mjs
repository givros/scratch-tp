import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// The Basis worker inherits the page's CSP. Embind normally generates a
// Function from a string for every C++ binding. Use its existing converters
// and the same WASM module with ordinary closures instead.
export async function basisWorker(path) {
  const source = await readFile(path, 'utf8');
  if (
    createHash('sha256').update(source).digest('hex') !==
    '8478b5b6d6b74e7d3082b89f6417321d8d1dc0307f2b30d4484bb11b441696a1'
  ) {
    throw new Error('Basis transcoder changed. Check its Embind callbacks against the offline player CSP.');
  }
  const worker = source
    .replace(
      /function createJsInvoker.*?(?=var __embind_register_class_constructor=)/s,
      `
      function craftInvokerFunction(name, types, classType, invoke, target) {
        return createNamedFunction(name, function (...args) {
          if (args.length !== types.length - 2) throwBindingError('Bad argument count for ' + name);
          const destructors = [];
          try {
            const wired = [];
            if (types[1] && classType) wired.push(types[1].toWireType(destructors, this));
            args.forEach((value, i) => wired.push(types[i + 2].toWireType(destructors, value)));
            const result = invoke(target, ...wired);
            if (!types[0].isVoid) return types[0].fromWireType(result);
          } finally {
            runDestructors(destructors);
          }
        });
      }
    `,
    )
    .replace(
      /var __emval_get_method_caller=.*?(?=var __emval_get_module_property=)/s,
      `
      var __emval_get_method_caller = (count, ptr, kind) => {
        const [returnType, ...types] = emval_lookupTypes(count, ptr);
        return emval_addMethodCaller((obj, fn, destructors, offset) => {
          const args = types.map(type => {
            const value = type.readValueFromPointer(offset);
            offset += type.argPackAdvance;
            return value;
          });
          const result = kind === 1 ? new fn(...args) : fn.call(obj, ...args);
          if (!returnType.isVoid) return emval_returnValue(returnType, destructors, result);
        });
      };
    `,
    );
  const notice = '/* Modified for Studio 3D: use static Embind callbacks for offline playback. */\n';
  return 'data:text/javascript;base64,' + Buffer.from(notice + worker).toString('base64');
}
