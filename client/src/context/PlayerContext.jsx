import { createContext, useState, useCallback } from 'react';

export const PlayerContext = createContext();

function shuffleArray(array, currentIndex) {
  const rest = array.filter((_, idx) => idx !== currentIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [array[currentIndex], ...rest];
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

  // Yeni bir şarkı başlat
  const playTrack = useCallback((track, list = [], project = null) => {
    setCurrentTrack(track);
    if (list.length > 0) setTrackList(list);
    if (project) setProjectInfo(project);
    setIsPlaying(true);
    setDirection('next');
  }, []);

  // Çalan şarkıyı durdur veya duran şarkıyı başlat
  const togglePlay = useCallback(() => {
    if (currentTrack) {
      setIsPlaying((prev) => !prev);
    }
  }, [currentTrack]);

  const playNext = useCallback(() => {
    if (!currentTrack || trackList.length === 0) return;
    const currentIndex = trackList.findIndex(t => t._id === currentTrack._id);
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
    const currentIndex = trackList.findIndex(t => t._id === currentTrack._id);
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
      if (nextShuffled && trackList.length > 1 && currentTrack) {
        const curIdx = trackList.findIndex(t => t._id === currentTrack._id);
        setTrackList(shuffleArray(trackList, curIdx >= 0 ? curIdx : 0));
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
    setCurrentTrack(null);
    setTrackList([]);
    setProjectInfo(null);
    setIsPlaying(false);
    setIsFullScreen(false);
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
        setIsPlaying,
        setIsFullScreen,
        playTrack,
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
