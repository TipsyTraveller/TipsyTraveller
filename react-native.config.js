// Only the Android app casts; on iOS the library would need its own native setup.
module.exports = {
  dependencies: {
    'react-native-google-cast': { platforms: { ios: null } },
  },
};
