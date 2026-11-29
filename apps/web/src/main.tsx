import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './styles.css';
import { TycoonApp } from './tycoon/TycoonApp';

// The PC brand tycoon prototype (branch refonte/tycoon-pc) replaces the factory game, whose code stays
// in the repository until the new direction is confirmed.
const root = document.getElementById('root');
if (!root) throw new Error('Point de montage de Silicon Empire introuvable.');
createRoot(root).render(<TycoonApp />);
