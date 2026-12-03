import './style.css';
import { TesselatorStudio } from './ui/app';

const appEl = document.getElementById('app');
if (appEl) {
  new TesselatorStudio(appEl);
}
