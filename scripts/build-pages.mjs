import { cp, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const workshop = resolve(fileURLToPath(new URL('../4e/dist/', import.meta.url)));
const teacher = resolve(fileURLToPath(new URL('../4e-prof/dist/', import.meta.url)));
const fifthGradeTeacher = resolve(fileURLToPath(new URL('../5e-prof/', import.meta.url)));
const studio = resolve(fileURLToPath(new URL('../moteur-3d/dist/', import.meta.url)));
const output = process.argv[2]
  ? resolve(process.argv[2])
  : fileURLToPath(new URL('../_site', import.meta.url));
const vendor = join(source, 'vendor', 'scratch-gui');
const redirect = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta http-equiv="refresh" content="0; url=./5e/">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Atelier Scratch</title>
</head>
<body><p><a href="./5e/">Ouvrir l’atelier Scratch de 5e</a></p></body>
</html>
`;

function contains(directory, file) {
  const path = relative(directory, file);
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`);
}

async function checkOutput() {
  const info = await lstat(output).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (!info) return false;
  if (!info.isDirectory()) throw new Error(`The staging path must be a directory: ${output}`);

  const entries = await readdir(output, { withFileTypes: true });
  if (!entries.length) return true;
  const knownEntries = entries.every(entry => ['4e', '4e-prof', '5e', '5e-prof', 'moteur-3d'].includes(entry.name)
    ? entry.isDirectory()
    : ['.nojekyll', 'index.html'].includes(entry.name) && entry.isFile());
  const previous = await readFile(join(output, 'index.html'), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  if (!knownEntries || previous !== redirect) {
    throw new Error(`The staging path already contains files from outside this build: ${output}`);
  }
  return true;
}

async function copyEditor(destination) {
  const entries = await readdir(source, { withFileTypes: true });
  const aliases = entries.filter(entry => entry.isSymbolicLink());
  const targets = await Promise.all(aliases.map(entry => realpath(join(source, entry.name))));
  // Dev aliases expose the same upstream assets beside the editor. Pages gets one real copy.
  const duplicateVendorPaths = new Set(targets.filter(target => contains(vendor, target) && target !== vendor));
  await cp(source, destination, {
    dereference: true,
    recursive: true,
    async filter(path) {
      if (duplicateVendorPaths.has(path)) return false;
      if (!contains(source, await realpath(path))) throw new Error(`Asset resolves outside dist: ${path}`);
      return true;
    },
  });
}

async function rebaseScratch(destination) {
  const directory = join(destination, 'vendor', 'scratch-gui');
  const bundlePath = join(directory, 'scratch-gui-standalone.js');
  const bundle = await readFile(bundlePath, 'utf8');
  const webpackPublicPath = /\.p="\/"/g;
  const mediaPipePath = 'solutionPath:"/chunks/mediapipe/face_detection"';
  if ([...bundle.matchAll(webpackPublicPath)].length !== 2 || !bundle.includes(mediaPipePath)) {
    throw new Error('Review Scratch asset paths before building Pages with a new Scratch GUI version.');
  }

  // Both webpack runtimes and the MediaPipe loader default to the domain root upstream.
  const published = bundle
    .replace(webpackPublicPath, '.p=new URL("./","undefined"!=typeof document?document.baseURI:self.location.href).href')
    .replace(mediaPipePath, 'solutionPath:new URL("./chunks/mediapipe/face_detection",document.baseURI).href');
  await writeFile(bundlePath, published);

  const noticePath = join(directory, 'SOURCE.txt');
  const upstreamNotice = await readFile(noticePath, 'utf8');
  const notice = upstreamNotice.replace('Unmodified standalone release and assets', 'Upstream standalone release and assets');
  await writeFile(noticePath, `${notice.trimEnd()}

The Pages build adjusts the bundle’s asset paths to use the editor’s URL.
`);
}

if ([source, workshop, teacher, fifthGradeTeacher, studio].some(directory => contains(directory, output) || contains(output, directory))) {
  throw new Error('The staging path must be separate from the build outputs.');
}
await checkOutput();
await mkdir(dirname(output), { recursive: true });
const work = await mkdtemp(join(dirname(output), '.scratch-pages-'));
try {
  const staged = join(work, 'site');
  const editor = join(staged, '5e');
  await mkdir(staged);
  await copyEditor(editor);
  await rebaseScratch(editor);
  await Promise.all([
    cp(workshop, join(staged, '4e'), { recursive: true }),
    cp(teacher, join(staged, '4e-prof'), { recursive: true }),
    cp(fifthGradeTeacher, join(staged, '5e-prof'), { recursive: true }),
    cp(studio, join(staged, 'moteur-3d'), { recursive: true }),
    writeFile(join(staged, 'index.html'), redirect),
    writeFile(join(staged, '.nojekyll'), ''),
  ]);
  if (await checkOutput()) await rm(output, { recursive: true });
  await rename(staged, output);
  console.log(`Built Scratch Pages in ${output}`);
} finally {
  await rm(work, { force: true, recursive: true });
}
