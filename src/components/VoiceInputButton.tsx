'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface VoiceInputButtonProps {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
}

export function VoiceInputButton({
  disabled,
  onTranscript,
  onError,
}: VoiceInputButtonProps) {
  const [supported, setSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  onTranscriptRef.current = onTranscript;
  onErrorRef.current = onError;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (Ctor) {
      setSupported(true);
    }

    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null;
    };
  }, []);

  if (!supported) return null;

  const toggleListening = () => {
    if (disabled) return;

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setIsListening(false);
      }
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    try {
      const recognition = new Ctor();
      recognition.lang = 'th-TH';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognition.onerror = (ev) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (ev?.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
          onErrorRef.current?.(
            ev.error === 'not-allowed'
              ? 'กรุณาอนุญาตการใช้ไมโครโฟนในเบราว์เซอร์'
              : `ไม่สามารถรับเสียงได้ (${ev.error})`
          );
        }
      };
      recognition.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result?.isFinal && result[0]?.transcript) {
            finalTranscript += result[0].transcript;
          }
        }
        const cleaned = finalTranscript.trim();
        if (cleaned) {
          onTranscriptRef.current(cleaned);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      onErrorRef.current?.('ไม่สามารถเริ่มบันทึกเสียงได้');
    }
  };

  return (
    <button
      type="button"
      onClick={toggleListening}
      disabled={disabled}
      title={isListening ? 'หยุดฟังเสียง' : 'พูดแทนพิมพ์ (ภาษาไทย/อังกฤษ)'}
      aria-label={isListening ? 'หยุดฟังเสียง' : 'พูดแทนพิมพ์'}
      aria-pressed={isListening}
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        isListening
          ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/50 hover:bg-rose-500/30'
          : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
      }`}
    >
      {isListening ? (
        <>
          <MicOff className="h-4.5 w-4.5" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 animate-ping rounded-full bg-rose-400" />
        </>
      ) : (
        <Mic className="h-4.5 w-4.5" />
      )}
    </button>
  );
}
