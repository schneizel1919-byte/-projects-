/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useCallback, useRef } from 'react';

export const PlayerContext = createContext();

function shuffleArray(array, currentIndex) {
  const safeIndex = currentIndex >= 0 && currentIndex < array.length ? currentIndex : 0;
  const rest = array.filter((_, idx) => idx !== safeIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [array[safeIndex], ...rest];
}

export const PlayerProvider = ({ children }) => {
  const [currentTrack, setCurrentTrack] = useState(null);
  const [trackList, setTrackList] = useState([]);
  const [projectInfo, setProjectInfo] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [loopMode, setLoopMode] = useState('off'); // 'off' | 'all' | 'one'
  const [shuffled, setShuffled] = useState(false);
  const [direction, setDirection] = useState(null); // 'next' | 'prev' | null
  const [externalSeek, setExternalSeek] = useState(null); // { time, nonce } for Listening Session / external jumps

  // Stores unshuffled order so disabling shuffle restores the exact original order
  const originalListRef = useRef([]);

  const updateCurrentTrackData = useCallback((updatedTrack) => {
    if (!updatedTrack?._id) return;
    setCurrentTrack((prev) =>
      prev && String(prev._id) === String(updatedTrack._id) ? { ...prev, ...updatedTrack } : prev
    );
    setTrackList((prev) =>
      prev.map((t) => (String(t._id) === String(updatedTrack._id) ? { ...t, ...updatedTrack } : t))
    );
  }, []);

  const requestSeek = useCallback((seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    setExternalSeek({ time: seconds, nonce: Date.now() + Math.random() });
  }, []);

  const playTrack = useCallback((track, list = [], project = null) => {
    setCurrentTrack(track);
    if (list.length > 0) {
      originalListRef.current = list;
      setShuffled(false);
      setTrackList(list);
    }
    if (project) setProjectInfo(project);
    setIsPlaying(true);
    setDirection('next');
  }, []);

  const togglePlay = useCallback(() => {
    if (currentTrack) {
      setIsPlaying((prev) => !prev);
    }
  }, [currentTrack]);

  const playNext = useCallback(() => {
    if (!currentTrack || trackList.length === 0) return;
    const currentIndex = trackList.findIndex((t) => t._id === currentTrack._id);
    if (currentIndex === -1) return;

    if (currentIndex < trackList.length - 1) {
      setDirection('next');
      setCurrentTrack(trackList[currentIndex + 1]);
      setIsPlaying(true);
    } else if (loopMode === 'all') {
      setDirection('next');
      setCurrentTrack(trackList[0]);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  }, [currentTrack, trackList, loopMode]);

  const playPrev = useCallback(() => {
    if (!currentTrack || trackList.length === 0) return;
    const currentIndex = trackList.findIndex((t) => t._id === currentTrack._id);
    if (currentIndex === -1) return;

    if (currentIndex > 0) {
      setDirection('prev');
      setCurrentTrack(trackList[currentIndex - 1]);
      setIsPlaying(true);
    } else if (loopMode === 'all') {
      setDirection('prev');
      setCurrentTrack(trackList[trackList.length - 1]);
      setIsPlaying(true);
    }
  }, [currentTrack, trackList, loopMode]);

  const toggleShuffle = useCallback(() => {
    setShuffled((prev) => {
      const nextShuffled = !prev;
      if (nextShuffled) {
        if (originalListRef.current.length === 0 && trackList.length > 0) {
          originalListRef.current = trackList;
        }
        if (trackList.length > 1 && currentTrack) {
          const curIdx = trackList.findIndex((t) => t._id === currentTrack._id);
          setTrackList(shuffleArray(trackList, curIdx));
        }
      } else if (originalListRef.current.length > 0) {
        setTrackList(originalListRef.current);
      }
      return nextShuffled;
    });
  }, [trackList, currentTrack]);

  const cycleLoop = useCallback(() => {
    setLoopMode((prev) => {
      if (prev === 'off') return 'all';
      if (prev === 'all') return 'one';
      return 'off';
    });
  }, []);

  const clearPlayer = useCallback(() => {
    originalListRef.current = [];
    setCurrentTrack(null);
    setTrackList([]);
    setProjectInfo(null);
    setIsPlaying(false);
    setIsFullScreen(false);
    setShuffled(false);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        trackList,
        projectInfo,
        isPlaying,
        isFullScreen,
        loopMode,
        shuffled,
        direction,
        externalSeek,
        setIsPlaying,
        setIsFullScreen,
        playTrack,
        updateCurrentTrackData,
        requestSeek,
        togglePlay,
        playNext,
        playPrev,
        toggleShuffle,
        cycleLoop,
        clearPlayer,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};
