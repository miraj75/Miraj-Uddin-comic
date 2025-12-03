
import { SceneData, Character, DialogueLine } from '../types';

// Helper to wrap text for canvas drawing
const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const width = ctx.measureText(currentLine + " " + word).width;
    if (width < maxWidth) {
      currentLine += " " + word;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  lines.push(currentLine);
  return lines;
};

// Helper to draw rounded rectangle
const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  if (w < 2 * r) r = w / 2;
  if (h < 2 * r) r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

const drawBubble = (ctx: CanvasRenderingContext2D, line: DialogueLine, char: Character, canvasW: number, canvasH: number) => {
    const x = (char.position.x / 100) * canvasW;
    const y = (char.position.y / 100) * canvasH;
    
    // Config
    const maxWidth = canvasW * 0.7; // Max width 70% of screen
    const padding = 24;
    const fontSize = 36;
    
    // 1. Measure Main Text
    ctx.font = `bold ${fontSize}px "Comic Neue", "Comic Sans MS", sans-serif`;
    const mainLines = wrapText(ctx, line.originalText, maxWidth - (padding * 2));
    
    // 2. Measure Sub Text
    let subLines: string[] = [];
    const subFontSize = fontSize * 0.7;
    if (line.translatedText) {
         ctx.font = `bold ${subFontSize}px "Inter", sans-serif`;
         subLines = wrapText(ctx, line.translatedText, maxWidth - (padding * 2));
    }
    
    // 3. Calculate Dimensions
    const lineHeight = fontSize * 1.2;
    const subLineHeight = subFontSize * 1.3;
    const separatorSpace = line.translatedText ? 16 : 0;
    
    const contentHeight = (mainLines.length * lineHeight) + separatorSpace + (subLines.length * subLineHeight);
    const boxHeight = contentHeight + (padding * 2);
    
    // Calculate Width
    ctx.font = `bold ${fontSize}px "Comic Neue", "Comic Sans MS", sans-serif`;
    const mainWidth = Math.max(...mainLines.map(l => ctx.measureText(l).width));
    ctx.font = `bold ${subFontSize}px "Inter", sans-serif`;
    const subWidth = Math.max(...subLines.map(l => ctx.measureText(l).width));
    
    const boxWidth = Math.max(mainWidth, subWidth) + (padding * 2);
    const boxLeft = x - (boxWidth / 2);
    
    // Bubble sits *above* the point (x,y)
    // The tail connects (x,y) to the bottom of the bubble
    const tailHeight = 25;
    const boxTop = y - boxHeight - tailHeight;
    
    // 4. Draw Shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, boxLeft + 6, boxTop + 6, boxWidth, boxHeight, 20);
    ctx.fill();
    ctx.restore();
    
    // 5. Draw Tail (Before box to hide seams, or after? After requires clean path)
    // Let's draw tail path then box path and fill/stroke together
    ctx.beginPath();
    // Tail triangle
    ctx.moveTo(x, y); // Tip
    ctx.lineTo(x - 15, y - tailHeight); // Left base
    ctx.lineTo(x + 15, y - tailHeight); // Right base
    ctx.closePath();
    
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'black';
    ctx.stroke();
    
    // 6. Draw Main Box
    ctx.fillStyle = 'white';
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 4;
    roundRect(ctx, boxLeft, boxTop, boxWidth, boxHeight, 20);
    ctx.fill();
    ctx.stroke();
    
    // Re-fill the connection area to cover the tail stroke overlap
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.moveTo(x - 12, y - tailHeight + 2);
    ctx.lineTo(x + 12, y - tailHeight + 2);
    ctx.lineTo(x, y - 4); 
    ctx.fill();

    // 7. Draw Text
    ctx.fillStyle = 'black';
    ctx.textAlign = 'center';
    
    let textY = boxTop + padding + (fontSize * 0.8);
    
    ctx.font = `bold ${fontSize}px "Comic Neue", "Comic Sans MS", sans-serif`;
    mainLines.forEach(l => {
        ctx.fillText(l, x, textY);
        textY += lineHeight;
    });
    
    if (subLines.length > 0) {
        textY += (separatorSpace / 2);
        
        // Background for translation
        const subBoxHeight = (subLines.length * subLineHeight) + 12;
        const subBoxWidth = subWidth + 30;
        
        ctx.fillStyle = char.color;
        roundRect(ctx, x - (subBoxWidth/2), textY - (subLineHeight/2) - 8, subBoxWidth, subBoxHeight, 8);
        ctx.fill();
        
        ctx.fillStyle = 'black';
        ctx.font = `bold ${subFontSize}px "Inter", sans-serif`;
        
        textY += 4; // Visual adjustment
        subLines.forEach(l => {
             ctx.fillText(l, x, textY);
             textY += subLineHeight;
        });
    }
};

export const renderAndExportVideo = async (sceneData: SceneData): Promise<void> => {
    // 1. Prepare Canvas
    const width = 720;
    const height = 1280;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No 2d context');

    // 2. Load Assets
    // Background Image
    const bgImg = new Image();
    bgImg.crossOrigin = "anonymous";
    bgImg.src = sceneData.imageUrl || '';
    await new Promise((resolve, reject) => {
        if (bgImg.complete) resolve(null);
        else {
            bgImg.onload = () => resolve(null);
            bgImg.onerror = () => reject(new Error("Failed to load background image"));
        }
    });

    // Audio Buffers
    const audioContext = new AudioContext();
    const audioBuffers: (AudioBuffer | null)[] = [];
    
    // Sequentially load audio to ensure order and resource availability
    for (const line of sceneData.lines) {
        if (line.audioUrl) {
            try {
                const resp = await fetch(line.audioUrl);
                const arrayBuffer = await resp.arrayBuffer();
                const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                audioBuffers.push(audioBuffer);
            } catch (e) {
                console.warn('Failed to load audio for export', e);
                audioBuffers.push(null);
            }
        } else {
            audioBuffers.push(null);
        }
    }

    // 3. Setup Recorder
    const streamDestination = audioContext.createMediaStreamDestination();
    const canvasStream = canvas.captureStream(30); // 30 FPS
    const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...streamDestination.stream.getAudioTracks()
    ]);

    const recorder = new MediaRecorder(combinedStream, { 
        mimeType: 'video/webm;codecs=vp9' 
    });
    
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { 
        if (e.data.size > 0) chunks.push(e.data); 
    };
    
    recorder.start();

    // 4. Playback / Render Loop
    let currentLineIndex = -1;
    let isFinished = false;

    const renderLoop = () => {
        if (isFinished) return;
        
        // Clear
        ctx.clearRect(0, 0, width, height);
        
        // Draw Background (cover style)
        // Calculate aspect ratios
        const bgRatio = bgImg.width / bgImg.height;
        const canvasRatio = width / height;
        let drawW = width;
        let drawH = height;
        let offsetX = 0;
        let offsetY = 0;

        if (bgRatio > canvasRatio) {
            drawW = height * bgRatio;
            offsetX = -(drawW - width) / 2;
        } else {
            drawH = width / bgRatio;
            offsetY = -(drawH - height) / 2;
        }
        ctx.drawImage(bgImg, offsetX, offsetY, drawW, drawH);
        
        // Draw Active Bubble
        if (currentLineIndex >= 0 && currentLineIndex < sceneData.lines.length) {
            const line = sceneData.lines[currentLineIndex];
            const char = sceneData.characters.find(c => c.id === line.characterId);
            if (char) {
                drawBubble(ctx, line, char, width, height);
            }
        }
        
        requestAnimationFrame(renderLoop);
    };
    
    // Start drawing
    renderLoop();

    // Sequence execution
    // Initial pause
    await new Promise(r => setTimeout(r, 500));

    for (let i = 0; i < sceneData.lines.length; i++) {
        currentLineIndex = i;
        const buffer = audioBuffers[i];
        
        if (buffer) {
            const source = audioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(streamDestination);
            source.start();
            // Wait for audio duration + small pause
            await new Promise(resolve => setTimeout(resolve, (buffer.duration * 1000) + 400));
        } else {
            // No audio, just show bubble for 3 seconds
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }
    
    // Final pause
    currentLineIndex = -1;
    await new Promise(r => setTimeout(r, 1000));

    // Finish
    isFinished = true;
    recorder.stop();
    
    // Wait for recorder stop
    await new Promise(resolve => recorder.onstop = resolve);
    
    audioContext.close();

    // Trigger Download
    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comictalk-${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 100);
};
