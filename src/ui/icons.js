import {
  Accessibility, AlertTriangle, ArrowRight, Bell, CalendarCheck, CalendarDays, CalendarPlus,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown,
  ClipboardCheck, ClipboardList, Droplet, Eye, HeartPulse, Inbox, Info, LayoutGrid,
  LogOut, Menu, Moon, Pencil, Pill, Plus, RotateCcw, Search, Settings, Shield, ShieldCheck,
  Smile, Stethoscope, Sun, Syringe, Trash2, UserCog, UserPlus, X, XCircle, createIcons,
} from 'lucide';

const icons = {
  Accessibility, AlertTriangle, ArrowRight, Bell, CalendarCheck, CalendarDays, CalendarPlus,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown,
  ClipboardCheck, ClipboardList, Droplet, Eye, HeartPulse, Inbox, Info, LayoutGrid,
  LogOut, Menu, Moon, Pencil, Pill, Plus, RotateCcw, Search, Settings, Shield, ShieldCheck,
  Smile, Stethoscope, Sun, Syringe, Trash2, UserCog, UserPlus, X, XCircle,
};

export function renderIcons() {
  createIcons({ icons });
}
