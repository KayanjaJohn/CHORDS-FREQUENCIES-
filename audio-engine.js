/* ChordFlow Pro sample-based instrument engine.
 * Uses Soundfont Player / MusyngKite samples; retains the original synth as a fallback.
 */
(function () {
  'use strict';
  const sampleNames = {
    piano:'acoustic_grand_piano', brightPiano:'bright_acoustic_piano', electricGrand:'electric_grand_piano',
    electricPiano:'electric_piano_1', softEP:'electric_piano_2', harpsichord:'harpsichord', celesta:'celesta',
    musicBox:'music_box', vibraphone:'vibraphone', marimba:'marimba', churchOrgan:'church_organ',
    drawbarOrgan:'drawbar_organ', accordion:'accordion', harmonica:'harmonica', nylonGuitar:'acoustic_guitar_nylon',
    steelGuitar:'acoustic_guitar_steel', cleanElectric:'electric_guitar_clean', mutedGuitar:'electric_guitar_muted',
    overdriveGuitar:'overdriven_guitar', fingerBass:'electric_bass_finger', pickBass:'electric_bass_pick',
    slapBass:'slap_bass_1', violin:'violin', cello:'cello', pizzStrings:'pizzicato_strings', trumpet:'trumpet',
    altoSax:'alto_sax', xylophone:'xylophone', glockenspiel:'glockenspiel', tubularBells:'tubular_bells',
    kalimba:'kalimba', steelDrums:'steel_drums', guitar:'acoustic_guitar_nylon', strings:'violin',
    synth:'electric_piano_2', organ:'church_organ', bell:'celesta', bass:'electric_bass_finger', flute:'harmonica'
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
    const pattern = (!isBacking && currentPreset && currentPreset.performancePattern) || 'block';
    const notes = frequencies.map((freq,index)=>({freq,index})).sort((a,b)=>a.freq-b.freq);
    const play = (note,time,noteDuration,gainScale=1) => activePlayer.play(midiNoteFromFrequency(note.freq,pitchShift),time,{
      duration:Math.max(0.07,noteDuration),gain:Math.min(1,0.82*volume*gainScale),
      attack:pattern==='muted'?0.003:0.015,decay:0.18,sustain:pattern==='muted'?0.25:0.75,release:pattern==='muted'?0.12:0.8
    });
    if(pattern==='block'||pattern==='pinch'||notes.length<2){notes.forEach(n=>play(n,startTime,duration,pattern==='pinch'?0.9:1));return;}
    if(['fingerpick','arpeggio','alternate','travis'].includes(pattern)){
      const sequence=pattern==='travis'?[0,Math.min(2,notes.length-1),Math.min(1,notes.length-1),Math.min(2,notes.length-1)]
        :pattern==='fingerpick'?[0,Math.min(2,notes.length-1),Math.min(3,notes.length-1),Math.min(4,notes.length-1),Math.min(3,notes.length-1),Math.min(2,notes.length-1)]
        :pattern==='alternate'?notes.map((_,i)=>i):[...notes.keys(),...notes.keys().slice(0,-1).reverse()];
      const step=Math.min(0.16,duration/Math.max(8,sequence.length+2));
      sequence.forEach((idx,i)=>play(notes[idx],startTime+i*step,Math.max(0.1,duration-i*step),i===0?1:0.82));return;
    }
    if(pattern==='tremolo'){const step=Math.min(0.09,duration/12);for(let t=0;t<Math.min(duration,0.8);t+=step)play(notes[notes.length-1],startTime+t,Math.max(0.08,step*1.5),0.72);notes.slice(0,-1).forEach(n=>play(n,startTime,duration,0.65));return;}
    if(pattern==='muted')notes.forEach((n,i)=>play(n,startTime+i*0.012,Math.min(duration,0.16),0.75));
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
      note.textContent = '🎹 Instrument samples are saved for offline use after you load each instrument once while online.';
      info.appendChild(note);
    }
  });
})();
