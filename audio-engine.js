/* ChordFlow Pro sample-based instrument engine.
 * Uses Soundfont Player / MusyngKite samples; retains the original synth as a fallback.
 */
(function () {
  'use strict';
  const sampleNames = {
    piano: 'acoustic_grand_piano',
    brightPiano: 'bright_acoustic_piano',
    electricGrand: 'electric_grand_piano',
    electricPiano: 'electric_piano_1',
    softEP: 'electric_piano_2',
    harpsichord: 'harpsichord',
    celesta: 'celesta',
    musicBox: 'music_box',
    vibraphone: 'vibraphone',
    marimba: 'marimba',
    churchOrgan: 'church_organ',
    drawbarOrgan: 'drawbar_organ',
    accordion: 'accordion',
    harmonica: 'harmonica',
    nylonGuitar: 'acoustic_guitar_nylon',
    steelGuitar: 'acoustic_guitar_steel',
    cleanElectric: 'electric_guitar_clean',
    mutedGuitar: 'electric_guitar_muted',
    overdriveGuitar: 'overdriven_guitar',
    fingerBass: 'electric_bass_finger',
    pickBass: 'electric_bass_pick',
    slapBass: 'slap_bass_1',
    violin: 'violin',
    cello: 'cello',
    pizzStrings: 'pizzicato_strings',
    trumpet: 'trumpet',
    altoSax: 'alto_sax'
  };
  const players = Object.create(null);
  const loadingPromises = Object.create(null);
  let activePlayer = null;
  let loadingKey = null;
  const originalScheduleChord = window.scheduleChord;
  const originalTogglePlay = window.togglePlay;
  const originalSelectInstrument = window.selectInstrument;

  function midiNoteFromFrequency(freq, cents) {
    // Fractional MIDI notes preserve the original sampled instrument while applying fine tuning.
    return 69 + 12 * Math.log2(freq / 440) + (Number(cents) || 0) / 100;
  }

  async function loadInstrument(key) {
    if (!window.Soundfont || !audioCtx) return null;
    if (players[key]) {
      activePlayer = players[key];
      return activePlayer;
    }
    if (loadingPromises[key]) return loadingPromises[key];
    loadingKey = key;
    const status = document.getElementById('playerStatus') || document.getElementById('instrumentLoadStatus');
    if (status) status.textContent = 'Downloading instrument samples…';
    try {
      const player = await (loadingPromises[key] = window.Soundfont.instrument(audioCtx, sampleNames[key] || 'acoustic_grand_piano', {
        soundfont: 'MusyngKite',
        destination: masterGain
      })); 
      players[key] = player;
      activePlayer = player;
      if (status) status.textContent = '✓ ' + (key.replace(/([A-Z])/g,' $1')) + ' sample instrument ready';
      return player;
    } catch (error) {
      console.warn('ChordFlow sample loading failed; using built-in synth:', error);
      if (status) status.textContent = '⚠ Sample download unavailable · built-in sound is being used';
      return null;
    } finally {
      loadingKey = null;
      delete loadingPromises[key];
    }
  }

  window.scheduleChord = function (frequencies, startTime, duration, isBacking) {
    if (!activePlayer) return originalScheduleChord(frequencies, startTime, duration, isBacking);
    const volume = isBacking ? (backingVolume ?? 0.6) : 1;
    frequencies.forEach(function (frequency) {
      const midiNote = midiNoteFromFrequency(frequency, pitchShift);
      activePlayer.play(midiNote, startTime, {
        duration: Math.max(0.08, duration),
        gain: 0.62 * volume,
        attack: 0.015,
        decay: 0.18,
        sustain: 0.75,
        release: 0.8
      });
    });
  };

  window.selectInstrument = function (key) {
    originalSelectInstrument(key);
    if (audioCtx) loadInstrument(key);
  };

  window.togglePlay = async function () {
    if (isPlaying) return originalTogglePlay();
    if (!currentPreset || !currentPreset.lines.length) return originalTogglePlay();
    initAudio();
    await loadInstrument(currentInstrument || 'piano');
    return originalTogglePlay();
  };

  window.addEventListener('load', function () {
    const info = document.getElementById('storageInfo');
    if (info) {
      const note = document.createElement('div');
      note.style.marginTop = '8px';
      note.textContent = '🎹 Real instrument samples load when you press Play (internet required on first use).';
      info.appendChild(note);
    }
  });
})();
