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

  const groovePatterns = {
    reggae:{kick:[0,4],snare:[2,6],hat:[0,2,4,6],open:[7]},
    dub:{kick:[0,5],snare:[2],hat:[2,6],open:[7]},
    pop:{kick:[0,4],snare:[2,6],hat:[0,1,2,3,4,5,6,7],open:[]},
    afro:{kick:[0,3,5],snare:[2,6],hat:[0,1,2,3,4,5,6,7],open:[7]},
    indie:{kick:[0,4],snare:[2,6],hat:[0,2,4,6],open:[]},
    folk:{kick:[0,4],snare:[2,6],hat:[0,2,4,6],open:[]},
    rock:{kick:[0,3,4],snare:[2,6],hat:[0,1,2,3,4,5,6,7],open:[7]},
    rnb:{kick:[0,3,5],snare:[2,6],hat:[0,2,3,4,6,7],open:[]},
    hiphop:{kick:[0,5],snare:[2,6],hat:[0,2,4,6],open:[7]},
    worship:{kick:[0,4],snare:[2,6],hat:[0,2,4,6],open:[7]},
    latin:{kick:[0,3,4,7],snare:[2,6],hat:[1,3,5,7],open:[]}
  };
  let drumNoiseBuffer = null;
  function noiseBuffer() {
    if (drumNoiseBuffer || !audioCtx) return drumNoiseBuffer;
    drumNoiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    const data = drumNoiseBuffer.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    return drumNoiseBuffer;
  }
  window.scheduleDrumGroove = function(startTime, beatDuration, style, level) {
    if (!audioCtx || !masterGain || !groovePatterns[style]) return;
    const groove = groovePatterns[style];
    const step = beatDuration / 2;
    const volume = Math.max(0,Math.min(1,Number(level)||0.75));
    const kick = (time, accent=1) => {
      const osc=audioCtx.createOscillator(), gain=audioCtx.createGain();
      osc.type='sine';
      osc.frequency.setValueAtTime(115,time);
      osc.frequency.exponentialRampToValueAtTime(42,time+0.12);
      gain.gain.setValueAtTime(0.0001,time);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,volume*0.48*accent),time+0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001,time+0.22);
      osc.connect(gain);gain.connect(masterGain);osc.start(time);osc.stop(time+0.24);
    };
    const noiseHit = (time, type, accent=1) => {
      const src=audioCtx.createBufferSource(), filter=audioCtx.createBiquadFilter(), gain=audioCtx.createGain();
      src.buffer=noiseBuffer();
      filter.type=type==='hat'?'highpass':'bandpass';
      filter.frequency.value=type==='hat'?type==='open'?6500:8500:1900;
      filter.Q.value=type==='hat'?0.7:0.8;
      const length=type==='hat'?0.055:type==='open'?0.32:0.16;
      const peak=volume*(type==='hat'?0.085:type==='open'?0.13:0.2)*accent;
      gain.gain.setValueAtTime(0.0001,time);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,peak),time+0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001,time+length);
      src.connect(filter);filter.connect(gain);gain.connect(masterGain);src.start(time);src.stop(time+length+0.01);
    };
    groove.kick.forEach((s,i)=>kick(startTime+s*step,i===0?1:0.78));
    groove.snare.forEach((s,i)=>noiseHit(startTime+s*step,'snare',i===1?1:0.82));
    groove.hat.forEach(s=>noiseHit(startTime+s*step,'hat',s%2===0?0.8:0.55));
    groove.open.forEach(s=>noiseHit(startTime+s*step,'open',0.9));
  };
  window.scheduleChord = function (frequencies, startTime, duration, isBacking, instrumentKey) {
    const key = instrumentKey || currentInstrument || 'piano';
    const player = players[key] || (key === currentInstrument ? activePlayer : null);
    if (!player) {
      const previous = currentInstrument;
      currentInstrument = key;
      originalScheduleChord(frequencies, startTime, duration, isBacking);
      currentInstrument = previous;
      return;
    }

    const volume = isBacking ? (backingVolume ?? 0.6) : 1;
    const pattern = (!isBacking && currentPreset && currentPreset.performancePattern) || 'block';
    const instrument = INSTRUMENTS[key] || INSTRUMENTS.piano;
    const notes = frequencies.map((freq,index)=>({freq,index})).sort((a,b)=>a.freq-b.freq);
    const sustain = Math.max(0, Math.min(1, Number(sustainLevel) || 0));
    const sustainDuration = duration * (0.78 + sustain * 0.85);
    const release = Math.min(3.2, Math.max(0.12, (instrument.release || 0.8) * (0.45 + sustain * 1.7)));
    const play = (note,time,noteDuration,gainScale=1) => player.play(
      midiNoteFromFrequency(note.freq,pitchShift),time,{
        duration:Math.max(0.07,noteDuration),
        gain:Math.min(1,0.82*volume*gainScale),
        attack:pattern==='muted'?0.003:Math.max(0.012,instrument.attack || 0.02),
        decay:instrument.decay || 0.2,
        sustain:Math.max(0.12, Math.min(1, (instrument.sustain || 0.5) + sustain*0.35)),
        release
      }
    );

    if(pattern==='block'||pattern==='pinch'||pattern==='legato'||notes.length<2) {
      notes.forEach(n=>play(n,startTime,sustainDuration,pattern==='pinch'?0.9:1));
    } else if(['fingerpick','arpeggio','alternate','travis','strumDown','strumUp','chop'].includes(pattern)) {
      let sequence=pattern==='travis'?[0,Math.min(2,notes.length-1),Math.min(1,notes.length-1),Math.min(2,notes.length-1)]
        :pattern==='fingerpick'?[0,Math.min(2,notes.length-1),Math.min(3,notes.length-1),Math.min(4,notes.length-1),Math.min(3,notes.length-1),Math.min(2,notes.length-1)]
        :pattern==='strumUp'?[...notes.keys()].reverse()
        :pattern==='chop'?[...notes.keys()]
        :pattern==='alternate'?notes.map((_,i)=>i):[...notes.keys(),...notes.keys().slice(0,-1).reverse()];
      if(pattern==='strumDown') sequence=[...notes.keys()];
      const step=pattern==='chop'?Math.min(0.025,duration/16):Math.min(pattern==='strumDown'||pattern==='strumUp'?0.035:0.16,duration/Math.max(8,sequence.length+2));
      sequence.forEach((idx,i)=>play(notes[idx],startTime+i*step,Math.max(0.1,pattern==='chop'?0.12:sustainDuration-i*step),i===0?1:0.82));
    } else if(pattern==='tremolo') {
      const step=Math.min(0.09,duration/12);
      for(let t=0;t<Math.min(duration,0.8);t+=step) play(notes[notes.length-1],startTime+t,Math.max(0.08,step*1.5),0.72);
      notes.slice(0,-1).forEach(n=>play(n,startTime,sustainDuration,0.65));
    } else if(pattern==='muted'||pattern==='palmMuted'||pattern==='staccato') {
      notes.forEach((n,i)=>play(n,startTime+i*(pattern==='muted'?0.012:0.018),Math.min(duration,pattern==='palmMuted'?0.22:0.16),0.75));
    }

    // A soft, filtered ambient bed follows each chord on both sampled and fallback instruments.
    const ambience = Math.max(0, Math.min(1, Number(ambientLevel) || 0));
    if (ambience > 0.005 && audioCtx && masterGain) {
      const padDuration = Math.min(8, sustainDuration + 0.5);
      const padRelease = Math.min(3.5, 0.6 + ambience * 2.2 + sustain * 0.8);
      const chordRoot = notes[0] ? notes[0].freq : 220;
      [1, 1.5, 2].forEach((ratio, index) => {
        const osc = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();
        osc.type = index === 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(chordRoot * ratio, startTime);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900 + ambience * 900, startTime);
        filter.Q.value = 0.45;
        const peak = ambience * 0.035 * volume / Math.max(1, notes.length);
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(peak, startTime + 0.35 + ambience * 0.5);
        gain.gain.setValueAtTime(peak, startTime + padDuration);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + padDuration + padRelease);
        osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
        osc.start(startTime);
        osc.stop(startTime + padDuration + padRelease + 0.05);
      });
    }
  };
  window.selectInstrument = function (key) {
    originalSelectInstrument(key);
    if (audioCtx) loadInstrument(key);
  };

  window.togglePlay = async function () {
    if (isPlaying) return originalTogglePlay();
    if (!currentPreset || !currentPreset.lines.length) return originalTogglePlay();
    initAudio();
    const requiredKeys = new Set([currentInstrument || 'piano']);
    (currentPreset.lines || []).forEach(line => {
      if (line.type === 'backing') requiredKeys.add(line.instrument || currentInstrument || 'piano');
    });
    await Promise.all(Array.from(requiredKeys).map(loadInstrument));
    activePlayer = players[currentInstrument || 'piano'] || activePlayer;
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
