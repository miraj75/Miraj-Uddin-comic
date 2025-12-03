import { GoogleGenAI, Type, Modality } from "@google/genai";
import { SceneData, Character, DialogueLine, MALE_VOICES, FEMALE_VOICES, CHARACTER_COLORS } from '../types';

const getAiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API Key not found");
  return new GoogleGenAI({ apiKey });
};

// Helper to assign voices based on gender
const assignCharacterAttributes = (charData: {name: string, gender: string}[]): Character[] => {
  let maleIndex = 0;
  let femaleIndex = 0;
  let colorIndex = 0;

  return charData.map((c) => {
    // Default to FEMALE if not specified, or if explictly female
    const isFemale = c.gender?.toUpperCase() === 'FEMALE';
    
    // Find a voice that matches the gender
    let voice;
    if (isFemale) {
        voice = FEMALE_VOICES[femaleIndex % FEMALE_VOICES.length];
        femaleIndex++;
    } else {
        voice = MALE_VOICES[maleIndex % MALE_VOICES.length];
        maleIndex++;
    }

    // Fallback if something went wrong
    if (!voice) voice = 'Puck';

    return {
      id: c.name.toLowerCase().replace(/\s+/g, '-'),
      name: c.name,
      gender: isFemale ? 'FEMALE' : 'MALE',
      voice: voice,
      color: CHARACTER_COLORS[colorIndex++ % CHARACTER_COLORS.length],
      position: { x: 30 + (colorIndex * 20), y: 40 }, // Spread positions
    };
  });
};

// Helper: Convert Raw PCM to WAV (Gemini returns raw PCM)
const pcmToWav = (pcmData: Uint8Array, sampleRate: number = 24000, numChannels: number = 1): Blob => {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  
  // RIFF chunk
  view.setUint32(0, 0x52494646, false); // "RIFF"
  view.setUint32(4, 36 + pcmData.length, true); // file size
  view.setUint32(8, 0x57415645, false); // "WAVE"
  
  // fmt chunk
  view.setUint32(12, 0x666d7420, false); // "fmt "
  view.setUint32(16, 16, true); // Size of fmt chunk
  view.setUint16(20, 1, true); // Audio format (1 for PCM)
  view.setUint16(22, numChannels, true); // Channels
  view.setUint32(24, sampleRate, true); // Sample rate
  view.setUint32(28, sampleRate * numChannels * 2, true); // Byte rate
  view.setUint16(32, numChannels * 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  
  // data chunk
  view.setUint32(36, 0x64617461, false); // "data"
  view.setUint32(40, pcmData.length, true);
  
  const wavBytes = new Uint8Array(header.byteLength + pcmData.byteLength);
  wavBytes.set(new Uint8Array(header), 0);
  wavBytes.set(pcmData, header.byteLength);
  
  return new Blob([wavBytes], { type: 'audio/wav' });
};

const base64ToBytes = (base64: string): Uint8Array => {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
};

export const parseScript = async (scriptText: string, targetLanguage: string = 'Bengali'): Promise<SceneData> => {
  const ai = getAiClient();
  
  const prompt = `
    Analyze the following movie script text.
    
    Tasks:
    1. Identify the visual scene description (concise, comic style).
    2. Identify all unique characters and DETERMINING THEIR GENDER (MALE or FEMALE) based on names (e.g. Ragazzo is Male, Ragazza is Female) or context.
    3. Extract dialogue lines. 
       CRITICAL INSTRUCTION FOR BILINGUAL SCRIPTS:
       The input often contains the SAME LINE repeated twice: once in the original language, and once in the translation (${targetLanguage}).
       They often appear as:
       "A (Name): Original Text. A (Name): Translated Text."
       OR
       "A (Name): Original Text."
       "A (Name): Translated Text."
       
       You MUST merge these into a SINGLE dialogue object.
       - text: "Original Text"
       - translatedText: "Translated Text"
       
       Do NOT treat the translation as a separate dialogue line.
       Do NOT split sentences on periods if they are part of the same language block. "Scusa. Ho bisogno..." is ONE text block.
    
    4. If no translation is present in the script, generate one in ${targetLanguage}.
    
    Script Input:
    ${scriptText}
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sceneDescription: { type: Type.STRING },
          characters: { 
            type: Type.ARRAY, 
            items: { 
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                gender: { type: Type.STRING, enum: ['MALE', 'FEMALE'] }
              }
            } 
          },
          lines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                characterName: { type: Type.STRING },
                text: { type: Type.STRING, description: "The original text (e.g. Italian)" },
                translatedText: { type: Type.STRING, description: `The translation (e.g. ${targetLanguage})` }
              }
            }
          }
        }
      }
    }
  });

  const data = JSON.parse(response.text || '{}');
  
  const characters = assignCharacterAttributes(data.characters || []);
  
  const lines: DialogueLine[] = (data.lines || []).map((line: any, index: number) => {
    const char = characters.find(c => c.name === line.characterName);
    // Clean quotes from text if present
    const cleanText = line.text ? line.text.replace(/^["'](.*)["']$/, '$1') : '';
    const cleanTranslation = line.translatedText ? line.translatedText.replace(/^["'](.*)["']$/, '$1') : '';
    
    return {
      id: `line-${index}`,
      characterId: char ? char.id : 'narrator',
      originalText: cleanText,
      translatedText: cleanTranslation,
    };
  });

  return {
    description: data.sceneDescription || "A conversation scene.",
    characters,
    lines,
    translationLanguage: targetLanguage
  };
};

export const generateSceneImage = async (description: string): Promise<string> => {
  const ai = getAiClient();
  const prompt = `A high quality, flat 2D vector art cartoon style illustration of: ${description}. Clear composition, wide shot, vibrant colors, suitable for a background where speech bubbles will be added.`;
  
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: prompt,
    config: {
      imageConfig: {
        aspectRatio: "9:16", // Vertical video format
      }
    }
  });

  // Extract base64 image
  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
    }
  }
  
  throw new Error("Failed to generate image");
};

// Fetch raw PCM bytes for a single text segment
const fetchTtsPcm = async (text: string, voiceName: string): Promise<Uint8Array> => {
    if (!text || !text.trim()) return new Uint8Array(0);

    const ai = getAiClient();
    let lastError;

    // Retry loop
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash-preview-tts",
                contents: [{ parts: [{ text: text.trim() }] }],
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName }
                        }
                    }
                }
            });

            const candidate = response.candidates?.[0];
            const base64Audio = candidate?.content?.parts?.[0]?.inlineData?.data;

            if (!base64Audio) {
                const finishReason = candidate?.finishReason || 'UNKNOWN';
                if (finishReason === 'SAFETY') throw new Error(`TTS blocked for safety (${finishReason})`);
                throw new Error(`TTS failed with reason: ${finishReason}`);
            }

            return base64ToBytes(base64Audio);

        } catch (e: any) {
             console.warn(`TTS attempt ${attempt} failed for text fragment: "${text.substring(0, 10)}..."`, e.message);
             lastError = e;
             if (attempt < 3) await new Promise(r => setTimeout(r, 800));
        }
    }
    throw lastError || new Error("TTS Generation failed");
}

export const generateLineAudio = async (originalText: string, voiceName: string, translatedText?: string): Promise<{ url: string, duration: number }> => {
  if (!originalText && !translatedText) return { url: '', duration: 0 };

  try {
      // 1. Generate Original Audio
      const pcm1 = await fetchTtsPcm(originalText, voiceName);
      
      let finalPcm = pcm1;

      // 2. Generate Translated Audio (if exists) and Concatenate
      if (translatedText && translatedText.trim()) {
          try {
              const pcm2 = await fetchTtsPcm(translatedText, voiceName);
              
              if (pcm2.length > 0) {
                // Create 1 second of silence (24000 samples * 2 bytes)
                // Gemini output is 24kHz 16-bit Mono = 48000 bytes per second
                const silenceDurationSec = 1.0;
                const silenceBytes = new Uint8Array(24000 * 2 * silenceDurationSec);
                
                // Concatenate: [PCM1] [Silence] [PCM2]
                const combined = new Uint8Array(pcm1.length + silenceBytes.length + pcm2.length);
                combined.set(pcm1, 0);
                combined.set(silenceBytes, pcm1.length);
                combined.set(pcm2, pcm1.length + silenceBytes.length);
                
                finalPcm = combined;
              }
          } catch (e) {
              console.warn("Failed to generate audio for translation, using original only.", e);
              // Fallback to just original audio if translation fails
          }
      }

      // 3. Convert final PCM to WAV Blob
      const blob = pcmToWav(finalPcm);
      const url = URL.createObjectURL(blob);
      
      // Calculate total duration: Bytes / (SampleRate * Channels * BytesPerSample)
      const duration = finalPcm.length / (24000 * 1 * 2);

      return { url, duration };

  } catch (e) {
      console.error("Full audio generation failed", e);
      throw e;
  }
};
