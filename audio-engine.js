/* ChordFlow Pro sample-based instrument engine.
 * Uses Soundfont Player / MusyngKite samples; retains the original synth as a fallback.
 */
(function () {
  'use strict';
  const sampleNames = {
    piano: 'acoustic_grand_piano',
    guitar: 'acoustic_guitar_nylon',
    strings: 'violin',
    synth: 'synth_strings_1',
    organ: 'church_organ',
    bell: 'celesta',
    bass: 'electric_bass_finger',
    flute: 'flute'
  };
  const players = Object.create(null);
  let activePlayer = null;
  let loadingKey = null;
  const originalScheduleChord = window.scheduleChord;
  const originalTogglePlay = window.togglePlay;
  const originalSelectInstrument = window.selectInstrument;

  function noteNameFromFrequency(freq) {
    const midi = Math.round(69 + 12 * Math.log2(freq / 440));
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    return names[(midi % 12 + 12) % 12] + (Math.floor(midi / 12) - 1);
  }

  async function loadInstrument(key) {
    if (!window.Soundfont || !window.audioCtx) return null;
    if (players[key]) {
      activePlayer = players[key];
      return activePlayer;
    }
    if (loadingKey === key) return null;
    loadingKey = key;
    const status = document.getElementById('playerStatus');
    if (status) status.textContent = 'Loading realistic instrument samples…';
    try {
      const player = await window.Soundfont.instrument(window.audioCtx, sampleNames[key] || 'acoustic_grand_piano', {
        soundfont: 'MusyngKite',
        destination: window.masterGain
      });
      players[key] = player;
      activePlayer = player;
      if (status) status.textContent = 'Ready · realistic samples loaded';
      return player;
    } catch (error) {
      console.warn('ChordFlow sample loading failed; using built-in synth:', error);
      if (status) status.textContent = 'Sample download unavailable · using built-in sound';
      return null;
    } finally {
      loadingKey = null;
    }
  }

  window.scheduleChord = function (frequencies, startTime, duration, isBacking) {
    if (!activePlayer || Math.abs(window.pitchShift || 0) > 0.5) {
      return originalScheduleChord(frequencies, startTime, duration, isBacking);
    }
    const volume = isBacking ? (window.backingVolume || 0.6) : 1;
    frequencies.forEach(function (frequency) {
      activePlayer.play(noteNameFromFrequency(frequency), startTime, {
        duration: Math.max(0.08, duration),
        gain: 0.22 * volume
      });
    });
  };

  window.selectInstrument = function (key) {
    originalSelectInstrument(key);
    if (window.audioCtx) loadInstrument(key);
  };

  window.togglePlay = async function () {
    if (window.isPlaying) return originalTogglePlay();
    if (!window.currentPreset || !window.currentPreset.lines.length) return originalTogglePlay();
    window.initAudio();
    await loadInstrument(window.currentInstrument || 'piano');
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
