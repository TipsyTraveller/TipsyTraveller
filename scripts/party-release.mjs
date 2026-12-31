// Builds the party release: the web version (TV screen and Cast receiver) and the Android APK on EAS.
//
//   npm run party:release                     web build, then the APK with the "party" profile
//   npm run party:release -- --deploy         also puts the web version on Firebase Hosting
//   npm run party:release -- --no-wait        starts the EAS build without waiting for it
//   npm run party:release -- --profile beta   another EAS profile (beta keeps the Dev Portal on)
//
// What the APK itself needs (EXPO_PUBLIC_*) lives in the profile in eas.json: EAS only uploads what
// git tracks. Credentials for this machine go in .env.local, which git ignores. They are only
// needed where `eas login` was not run, for example EXPO_TOKEN=<Expo access token>. Keep to the
// file names Expo knows: Metro fails on any other file that starts with .env.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const ENV_FILE = '.env.local';
const DEFAULT_PROFILE = 'party';

const args = process.argv.slice(2);
const deploy = args.includes('--deploy');
const easArgs = args.filter((arg) => arg !== '--deploy');
const hasProfile = easArgs.some((arg) => arg === '--profile' || arg.startsWith('--profile='));

// Values already in the environment win from the file.
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const run = (label, command, commandArgs) => {
  console.log(`\n== ${label} ==`);
  const { error, status } = spawnSync(command, commandArgs, { stdio: 'inherit' });
  if (error?.code === 'ENOENT') {
    console.error(`${command} is niet gevonden. Installeer het eerst (eas: npm install -g eas-cli).`);
    process.exit(1);
  }
  if (status !== 0) {
    console.error(`${label} is mislukt.`);
    process.exit(status ?? 1);
  }
};

run('Webversie voor tv en cast', 'npm', ['run', deploy ? 'party:deploy' : 'party:build']);
run('Android-apk op EAS', 'eas', [
  'build', '--platform', 'android',
  ...(hasProfile ? [] : ['--profile', DEFAULT_PROFILE]),
  '--non-interactive',
  ...easArgs,
]);
