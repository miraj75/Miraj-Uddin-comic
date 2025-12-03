
import React, { useState, useRef, useEffect } from 'react';
import { Play, Square, Wand2, Video, Loader2, Music, Type as TypeIcon, ArrowLeft, RefreshCw, MessageSquare, Download, PlusCircle, Users } from 'lucide-react';
import { parseScript, generateSceneImage, generateLineAudio } from './services/geminiService';
import { renderAndExportVideo } from './services/videoGenerator';
import { SceneData, AppState, AVAILABLE_VOICES } from './types';
import Bubble from './components/Bubble';
import DraggableMarker from './components/DraggableMarker';

const DEFAULT_SCRIPT = `Scene: A cozy coffee shop in Paris.

A (Ragazzo): Scusa. Ho bisogno del tuo numero di telefono.  A (Ragazzo): মাফ করো। আমার তোমার ফোন নম্বর দরকার।
B (Ragazza): Certo. Il mio numero è 3-4-5-8-0-1.  B (Ragazza): অবশ্যই। আমার নম্বর হলো ৩-৪-৫-৮-০-১।
A (Ragazzo): Grazie. Abiti in città?  A (Ragazzo): ধন্যবাদ। তুমি কি শহরে থাকো?
B (Ragazza): No, abito in un paese vicino. B (Ragazza): না, আমি কাছের একটি গ্রামে থাকি।
A (Ragazzo): Qual è il tuo indirizzo esatto? A (Ragazzo): তোমার সঠিক ঠিকানা কী?
B (Ragazza): Non importa adesso. Lo scrivo dopo.  B (Ragazza): এখন দরকার নেই। আমি পরে লিখব।
A (Ragazzo): Va bene. Ti chiamo domani.  A (Ragazzo): ঠিক আছে। আমি তোমাকে কাল ফোন করব।
B (Ragazza): Perfetto. A presto!  B (Ragazza): দারুণ। শীঘ্রই দেখা হবে!`;

export default function App() {
  // State
  const [appState, setAppState] = useState<AppState>(AppState.INPUT);
  const [script, setScript] = useState(DEFAULT_SCRIPT);
  const [targetLang, setTargetLang] = useState('Bengali');
  const [sceneData, setSceneData] = useState<SceneData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  
  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentLineIndex, setCurrentLineIndex] = useState<number>(-1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // 1. Step 1: Analyze Script
  const handleAnalyze = async () => {
    setIsLoading(true);
    setLoadingStep('Analyzing script...');
    try {
      const data = await parseScript(script, targetLang);
      setSceneData(data);
      setAppState(AppState.REVIEW);
    } catch (error) {
      console.error(error);
      alert('Error analyzing script. Please check your API Key.');
    } finally {
      setIsLoading(false);
      setLoadingStep('');
    }
  };

  // 2. Step 2: Generate Assets (Image + Audio)
  const handleGenerateAssets = async () => {
    if (!sceneData) return;
    setIsLoading(true);
    setAppState(AppState.GENERATING);
    
    try {
      // 1. Generate Image (if not exists)
      let imageUrl = sceneData.imageUrl;
      if (!imageUrl) {
        setLoadingStep('Generating scene background...');
        imageUrl = await generateSceneImage(sceneData.description);
      }

      // 2. Generate Audio for all lines (Regenerate all to ensure sync with text)
      setLoadingStep('Generating speech for ' + sceneData.lines.length + ' lines...');
      const updatedLines = [...sceneData.lines];
      
      for (let i = 0; i < updatedLines.length; i++) {
        const line = updatedLines[i];
        const character = sceneData.characters.find(c => c.id === line.characterId);
        
        // Update status for user feedback
        setLoadingStep(`Generating audio (${i + 1}/${updatedLines.length})...`);
        
        // Add a delay to prevent Rate Limiting and allow server recovery
        if (i > 0) await new Promise(r => setTimeout(r, 1000));
        
        if (character && line.originalText && line.originalText.trim()) {
          try {
             // Pass texts separately to ensure they are generated independently and then merged
             const { url, duration } = await generateLineAudio(line.originalText, character.voice, line.translatedText);
             updatedLines[i].audioUrl = url;
             updatedLines[i].duration = duration;
          } catch (e) {
             console.error(`Failed audio for line ${i}: ${line.originalText}`, e);
          }
        }
      }

      setSceneData({
        ...sceneData,
        imageUrl,
        lines: updatedLines
      });
      setAppState(AppState.READY);

    } catch (error) {
      console.error(error);
      alert('Error generating assets. Check console for details.');
      setAppState(AppState.REVIEW); // Go back to review on error
    } finally {
      setIsLoading(false);
      setLoadingStep('');
    }
  };

  const handleExportVideo = async () => {
    if (!sceneData) return;
    setIsLoading(true);
    setLoadingStep('Rendering Video (this happens in real-time)...');
    try {
        await renderAndExportVideo(sceneData);
    } catch (e) {
        console.error("Video export failed", e);
        alert("Failed to export video. Please try again.");
    } finally {
        setIsLoading(false);
        setLoadingStep('');
    }
  };

  // Editing Handlers
  const handleLineUpdate = (index: number, field: 'originalText' | 'translatedText', value: string) => {
    if (!sceneData) return;
    const newLines = [...sceneData.lines];
    newLines[index] = { ...newLines[index], [field]: value };
    setSceneData({ ...sceneData, lines: newLines });
  };

  const handleDescriptionUpdate = (value: string) => {
    if (!sceneData) return;
    setSceneData({ ...sceneData, description: value });
  };

  const updateCharacterPosition = (charId: string, x: number, y: number) => {
    if (!sceneData) return;
    const updatedChars = sceneData.characters.map(c => 
      c.id === charId ? { ...c, position: { x, y } } : c
    );
    setSceneData({ ...sceneData, characters: updatedChars });
  };

  const updateCharacterVoice = (charId: string, newVoice: string) => {
    if (!sceneData) return;
    const updatedChars = sceneData.characters.map(c => 
      c.id === charId ? { ...c, voice: newVoice } : c
    );
    setSceneData({ ...sceneData, characters: updatedChars });
  };
  
  // Preview Single Voice
  const previewVoice = async (charId: string) => {
      const char = sceneData?.characters.find(c => c.id === charId);
      if(!char) return;
      
      const testText = "Hello, this is my voice.";
      try {
          // Play a simple snippet
          const { url } = await generateLineAudio(testText, char.voice);
          const audio = new Audio(url);
          audio.play();
      } catch (e) {
          console.error("Voice preview failed", e);
          alert("Couldn't preview voice. Check API limits.");
      }
  }

  // Playback Logic
  const playLine = async (index: number) => {
    if (!sceneData || index >= sceneData.lines.length) {
      setIsPlaying(false);
      setCurrentLineIndex(-1);
      return;
    }

    setCurrentLineIndex(index);
    const line = sceneData.lines[index];

    if (line.audioUrl) {
      if (audioRef.current) {
        audioRef.current.src = line.audioUrl;
        
        // Setup completion handler
        audioRef.current.onended = () => {
          setTimeout(() => playLine(index + 1), 500);
        };

        // Setup error handler to skip bad audio
        audioRef.current.onerror = (e) => {
            console.error(`Audio play error line ${index}`, e);
            setTimeout(() => playLine(index + 1), 1000);
        }

        try {
            await audioRef.current.play();
        } catch (e) {
            console.error("Audio play blocked or failed", e);
            // If play fails (e.g. strict autoplay policy), try to skip
            setTimeout(() => playLine(index + 1), 1000);
        }
      } else {
         setTimeout(() => playLine(index + 1), 2000);
      }
    } else {
      // No audio for this line, just wait a bit and proceed
      setTimeout(() => playLine(index + 1), 3000);
    }
  };

  const startPlayback = () => {
    if (!sceneData) return;
    setIsPlaying(true);
    playLine(0);
  };

  const stopPlayback = () => {
    setIsPlaying(false);
    setCurrentLineIndex(-1);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  };

  const handleReset = () => {
    if (window.confirm("Start a new project? Current progress will be lost.")) {
      stopPlayback();
      setAppState(AppState.INPUT);
      setSceneData(null);
      setScript(DEFAULT_SCRIPT);
    }
  };

  // Helper to get active line info
  const activeLine = sceneData?.lines[currentLineIndex];
  const activeCharacter = sceneData?.characters.find(c => c.id === activeLine?.characterId);

  // --- RENDERING ---

  if (!process.env.API_KEY) {
      return (
          <div className="flex h-screen w-full items-center justify-center bg-slate-900 text-white">
             <div className="text-center p-8 border border-slate-700 rounded-xl bg-slate-800 shadow-2xl">
                 <h1 className="text-3xl font-bold mb-4">ComicTalk Config Error</h1>
                 <p>API_KEY environment variable is missing.</p>
             </div>
          </div>
      )
  }

  return (
    <div className="flex h-screen w-full bg-slate-100 font-sans text-slate-900">
      
      {/* --- Sidebar (Controls) --- */}
      <div className="w-1/3 min-w-[350px] max-w-[450px] flex flex-col border-r border-slate-200 bg-white shadow-lg z-20">
        <header className="p-6 border-b border-slate-100 bg-white z-10">
          <div className="flex items-center gap-2 mb-1">
            <div className="bg-yellow-400 p-2 rounded-lg border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                <Wand2 size={20} className="text-black" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">ComicTalk</h1>
          </div>
          <p className="text-sm text-slate-500">Create conversational videos with AI.</p>
        </header>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
          
          {/* STEP 1: INPUT */}
          {appState === AppState.INPUT && (
            <section className="animate-in fade-in slide-in-from-left-4 duration-300">
                <label className="block text-sm font-bold mb-2 flex items-center gap-2">
                    <TypeIcon size={16}/> Script
                </label>
                <textarea
                value={script}
                onChange={(e) => setScript(e.target.value)}
                className="w-full h-64 p-4 text-sm bg-slate-50 border-2 border-slate-200 rounded-xl focus:border-yellow-400 focus:outline-none resize-none transition-all font-mono shadow-inner mb-4"
                placeholder="Enter your script here..."
                />
                
                <div className="mb-6">
                <label className="block text-sm font-bold mb-2">Translation Language</label>
                <select 
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full p-2 border-2 border-slate-200 rounded-lg bg-white focus:border-yellow-400 focus:outline-none"
                >
                    <option value="Italian">Italian</option>
                    <option value="Spanish">Spanish</option>
                    <option value="French">French</option>
                    <option value="German">German</option>
                    <option value="Japanese">Japanese</option>
                    <option value="Bengali">Bengali</option>
                    <option value="Hindi">Hindi</option>
                </select>
                </div>

                <button
                onClick={handleAnalyze}
                disabled={isLoading || script.length < 10}
                className="w-full py-4 bg-black text-white font-bold rounded-xl shadow-[4px_4px_0px_0px_rgba(250,204,21,1)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(250,204,21,1)] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                {isLoading ? <Loader2 className="animate-spin" /> : <Wand2 size={18} />}
                Analyze Script
                </button>
            </section>
          )}

          {/* STEP 2 & 3: REVIEW / READY */}
          {(appState === AppState.REVIEW || appState === AppState.READY || appState === AppState.GENERATING) && sceneData && (
             <section className="animate-in fade-in slide-in-from-right-4 duration-300">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold flex items-center gap-2">
                        <MessageSquare size={18} />
                        Review & Edit
                    </h2>
                    {appState === AppState.REVIEW && (
                        <button 
                            onClick={() => setAppState(AppState.INPUT)}
                            className="text-xs text-slate-500 hover:text-black flex items-center gap-1"
                        >
                            <ArrowLeft size={12}/> Back
                        </button>
                    )}
                </div>

                <div className="mb-6 space-y-2">
                    <label className="text-xs font-bold uppercase text-slate-400">Scene Description</label>
                    <textarea 
                        value={sceneData.description}
                        onChange={(e) => handleDescriptionUpdate(e.target.value)}
                        className="w-full p-3 text-sm bg-blue-50 border border-blue-100 rounded-lg focus:border-blue-300 focus:outline-none resize-none h-24"
                    />
                </div>

                {/* Character Config */}
                <div className="mb-6">
                    <label className="text-xs font-bold uppercase text-slate-400 mb-2 flex items-center gap-1">
                        <Users size={12} /> Characters & Voices
                    </label>
                    <div className="space-y-2">
                        {sceneData.characters.map((char) => (
                            <div key={char.id} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-black/50 border border-black/10 shadow-inner" style={{backgroundColor: char.color}}>
                                        {char.name.substring(0, 1)}
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold leading-none">{char.name}</p>
                                        <p className="text-[10px] text-slate-500 font-medium mt-0.5">{char.gender}</p>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button 
                                        onClick={() => previewVoice(char.id)}
                                        className="p-1.5 text-slate-400 hover:text-black bg-slate-50 hover:bg-slate-100 rounded-lg"
                                        title="Preview Voice"
                                    >
                                        <Play size={12} />
                                    </button>
                                    <select 
                                        value={char.voice}
                                        onChange={(e) => updateCharacterVoice(char.id, e.target.value)}
                                        className="text-xs font-medium border border-slate-200 rounded-lg p-1.5 bg-slate-50 focus:border-yellow-400 focus:outline-none w-24 cursor-pointer hover:bg-white transition-colors"
                                    >
                                        {AVAILABLE_VOICES.map(v => (
                                            <option key={v} value={v}>{v}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <label className="text-xs font-bold uppercase text-slate-400 mb-2 block">Dialogue Lines</label>
                <div className="space-y-4 mb-8">
                    {sceneData.lines.map((line, idx) => {
                        const char = sceneData.characters.find(c => c.id === line.characterId);
                        return (
                            <div key={line.id} className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm hover:border-slate-300 transition-colors">
                                <div className="flex items-center gap-2 mb-2">
                                    <div className="w-3 h-3 rounded-full" style={{backgroundColor: char?.color || '#ccc'}}></div>
                                    <span className="text-xs font-bold uppercase text-slate-600">
                                        {char?.name || 'Unknown'} 
                                        {char?.gender && <span className="ml-1 opacity-50">({char.gender[0]})</span>}
                                    </span>
                                </div>
                                <div className="space-y-2">
                                    <input
                                        type="text"
                                        value={line.originalText}
                                        onChange={(e) => handleLineUpdate(idx, 'originalText', e.target.value)}
                                        className="w-full p-2 text-sm border border-slate-100 rounded bg-slate-50 focus:bg-white focus:border-yellow-400 focus:outline-none transition-colors"
                                        placeholder="Original text"
                                    />
                                    <input
                                        type="text"
                                        value={line.translatedText || ''}
                                        onChange={(e) => handleLineUpdate(idx, 'translatedText', e.target.value)}
                                        className="w-full p-2 text-sm border border-slate-100 rounded bg-slate-50 text-blue-600 focus:bg-white focus:border-blue-400 focus:outline-none transition-colors"
                                        placeholder="Translation"
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
             </section>
          )}

        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-slate-200 bg-slate-50 z-10">
            {/* Generate Button (Review Mode) */}
            {appState === AppState.REVIEW && (
                <button
                    onClick={handleGenerateAssets}
                    disabled={isLoading}
                    className="w-full py-4 bg-black text-white font-bold rounded-xl shadow-[4px_4px_0px_0px_rgba(250,204,21,1)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(250,204,21,1)] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition-all flex items-center justify-center gap-2"
                >
                    {isLoading ? (
                         <><Loader2 className="animate-spin" /> {loadingStep}</>
                    ) : (
                         <><Video size={18} /> Generate Video Assets</>
                    )}
                </button>
            )}

            {/* Generating State */}
            {(appState === AppState.GENERATING || (isLoading && appState === AppState.READY)) && (
                 <div className="flex flex-col items-center justify-center text-slate-500 py-2">
                     <Loader2 className="animate-spin mb-2" size={24}/>
                     <p className="text-sm font-medium animate-pulse">{loadingStep}</p>
                 </div>
            )}

            {/* Ready State Controls */}
            {appState === AppState.READY && !isLoading && sceneData && (
               <div className="space-y-3">
                   <div className="flex gap-4">
                       {!isPlaying ? (
                           <button 
                            onClick={startPlayback}
                            className="flex-1 py-3 bg-green-500 text-white font-bold rounded-lg shadow-[0px_4px_0px_0px_rgba(21,128,61,1)] hover:bg-green-400 active:translate-y-[2px] active:shadow-[0px_2px_0px_0px_rgba(21,128,61,1)] transition-all flex justify-center items-center gap-2"
                           >
                               <Play size={20} fill="currentColor" /> Play
                           </button>
                       ) : (
                           <button 
                            onClick={stopPlayback}
                            className="flex-1 py-3 bg-red-500 text-white font-bold rounded-lg shadow-[0px_4px_0px_0px_rgba(185,28,28,1)] hover:bg-red-400 active:translate-y-[2px] active:shadow-[0px_2px_0px_0px_rgba(185,28,28,1)] transition-all flex justify-center items-center gap-2"
                           >
                               <Square size={20} fill="currentColor" /> Stop
                           </button>
                       )}
                   </div>
                   
                   {!isPlaying && (
                       <div className="space-y-2">
                           <div className="flex gap-2">
                               <button
                                   onClick={handleGenerateAssets} 
                                   className="flex-1 py-2 bg-white border border-slate-300 text-slate-600 font-bold rounded-lg hover:bg-slate-50 hover:text-black transition-colors flex items-center justify-center gap-2 text-sm"
                               >
                                   <RefreshCw size={14} /> Update Assets
                               </button>
                               <button
                                   onClick={handleExportVideo} 
                                   className="flex-1 py-2 bg-slate-900 text-white font-bold rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 text-sm"
                               >
                                   <Download size={14} /> Download Video
                               </button>
                           </div>
                           <button
                                onClick={handleReset}
                                className="w-full py-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors flex items-center justify-center gap-2 text-sm font-semibold"
                           >
                                <PlusCircle size={16} /> Start New Project
                           </button>
                       </div>
                   )}

                   {isPlaying && (
                      <div className="text-center text-xs font-mono text-slate-500">
                          Playing Line: {currentLineIndex + 1} / {sceneData.lines.length}
                      </div>
                   )}
               </div>
            )}
        </div>
      </div>

      {/* --- Main Stage (Canvas/Preview) --- */}
      <div className="flex-1 bg-slate-200 flex items-center justify-center p-8 overflow-hidden relative">
        <div 
          ref={canvasRef}
          className="relative aspect-[9/16] h-full max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden border-8 border-white ring-1 ring-slate-300 select-none"
        >
          {sceneData?.imageUrl ? (
            <img 
                src={sceneData.imageUrl} 
                alt="Scene Background" 
                className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 bg-slate-100 p-8 text-center">
                <Video size={64} className="mb-4 opacity-20"/>
                <p className="font-bold text-xl opacity-40">Preview Area</p>
                <p className="text-sm opacity-40 mt-2 max-w-xs">
                    {appState === AppState.INPUT ? 'Enter a script to begin.' : 'Assets will appear here after generation.'}
                </p>
                {isLoading && (
                    <div className="mt-8 flex flex-col items-center">
                        <Loader2 className="animate-spin text-yellow-500 mb-2" size={32}/>
                        <p className="text-yellow-600 font-medium">{loadingStep}</p>
                    </div>
                )}
            </div>
          )}

          {/* Overlay Layer */}
          {sceneData && (
            <>
              {/* Markers: Show in REVIEW (if we had image) or READY mode when NOT playing */}
              {(appState === AppState.READY && !isPlaying && !isLoading) && (
                <div className="absolute inset-0 z-50">
                   {sceneData.characters.map(char => (
                     <DraggableMarker
                        key={char.id}
                        x={char.position.x}
                        y={char.position.y}
                        label={char.name}
                        color={char.color}
                        onDragEnd={(x, y) => updateCharacterPosition(char.id, x, y)}
                        containerRef={canvasRef}
                     />
                   ))}
                </div>
              )}

              {/* Playback Bubbles */}
              <div className="absolute inset-0 z-40 pointer-events-none">
                 {/* Only show the bubble for the active speaker */}
                 {activeCharacter && activeLine && (
                     <Bubble
                        key={activeLine.id} // Re-mount for animation reset on new line
                        text={activeLine.originalText}
                        subText={activeLine.translatedText}
                        isVisible={true}
                        position={activeCharacter.position}
                        color={activeCharacter.color}
                        isRightSide={false} // Currently unused, layout is centered above char
                     />
                 )}
              </div>
            </>
          )}

          {/* Hidden Audio Element */}
          <audio ref={audioRef} className="hidden" />
          
        </div>
        
        {/* Helper Hint */}
        {appState === AppState.READY && !isPlaying && !isLoading && (
            <div className="absolute top-8 bg-white/90 backdrop-blur px-4 py-2 rounded-full shadow-lg text-sm font-medium animate-bounce text-slate-800 border border-white/50">
                Drag characters to position speech bubbles!
            </div>
        )}
      </div>
    </div>
  );
}
