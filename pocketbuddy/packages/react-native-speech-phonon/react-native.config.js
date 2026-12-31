module.exports = {
  dependency: {
    platforms: {
      android: {
        packageImportPath:
          'import com.pocketbuddy.speech.phonon.RNSpeechPhononPackage;',
        packageInstance: 'new RNSpeechPhononPackage()',
      },
      ios: {},
    },
  },
};
