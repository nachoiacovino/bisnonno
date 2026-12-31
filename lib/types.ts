/** The family as it's kept, by lib/tree.js and lib/import.js. */
export type Lang = 'en' | 'es' | 'ru' | 'pt' | 'de';
/** The app has no Portuguese or German. Only the family's page does. */
export type AppLang = 'en' | 'es' | 'ru';
export type Grade = 'proven' | 'probable' | 'lead';
/** The same, and what the family knows without a document. */
export type Sure = Grade | 'family';
/** What a claim stands on. person: a source of theirs, but nobody said which. file: only an imported file. null: nothing. */
export type Stands = 'record' | 'memory' | 'web' | 'person' | 'file' | null;
export interface Mark { at: [number, number, number, number]; text: string }
export interface Happening { what?: string; date?: string; place?: string; at?: string; text?: string; sure?: string; sources?: string[]; with?: string; sort?: number; show?: boolean }
export interface Person { id: string; ref?: string; also?: string[]; /** Who they were taken for, and aren't. */ not?: string[]; with?: string[]; name: string; sex?: string; birth?: Happening; death?: Happening; life?: Happening[]; living?: boolean; maybe?: boolean; notes?: string; sources: string[]; photo?: string }
export interface Second { result: 'agrees' | 'differs' | 'unclear' | 'unread'; notes?: { page?: string; saw?: unknown; says?: string }[] }
/** by: the agent that saved it. Nobody else's business, so it never goes to the family's link. */
export interface Link { by?: string; child: string; parent: string; grade: Grade; said?: Sure; why?: string; sources: string[]; second?: Second; proposed?: { by: string; why: string }; doubted?: { by: string; why: string }; checked?: string; /** They said it to an agent, which marked it. */ via?: { by: string; said: string } }
export interface Source { by?: string; id: string; kind: 'record' | 'memory' | 'web' | 'file'; title: string; says?: string; url?: string; page?: string; marks?: Mark[]; told_by?: string; unopened?: boolean; /** Its page is among the pictures, as in a shared tree. */ scan?: boolean; /** Which archive has it, and in what box. */ where?: string }
export interface Picture { id?: string; title?: string; text?: string; date?: string; place?: string; at?: string; credit?: string; url?: string; sure?: Grade | 'context'; people: string[]; paper?: string; marks?: Mark[]; sources?: string[]; page?: string; file?: string; path?: string; mark?: string }
export interface Place { id: string; name: string; at: [number, number]; notes?: string }
export interface Told { id?: string; title: string; text?: string; sources?: string[]; people?: string[]; sure?: Grade }
export interface Task {
  by?: string; id: string; title: string; details?: string; message?: string; translation?: string; kind?: string; url?: string; done?: boolean;
  /** A letter: the office, its address, where that address is published, and the subject. */
  to_name?: string; to?: string; found?: string; subject?: string;
  /** The day it went out. */
  sent?: string;
}
export interface Family {
  /** The name of the tree, in what the family sees. */
  title?: string;
  version: number; root: string | null; next: number;
  people: Record<string, Person>; links: Link[]; sources: Record<string, Source>; tasks: Task[];
  pictures?: Picture[]; places?: Record<string, Place>; stories?: Told[]; questions?: Told[]; /** What is known of the relatives who come from a couple. places: where they were born or went. */
  branches?: (Told & { people: string[]; places?: string[] })[]; searched?: Told[]; said?: Record<string, Record<string, string>>;
}
/** What the importer found in a file. */
export interface Report { people: number; program?: string; living: number; solid?: number; bare?: number; proven?: number; oddCount?: number; odd?: { name: string; why: string }[]; doubtCount?: number; doubts?: { name: string; why: string }[]; twinCount?: number; twins?: { name: string; born: string }[]; kept?: string }
/** What somebody wrote on a shared tree. */
export interface Note {
  id: string; at: string; name: string; text: string;
  /** Who it's about. */
  person: string | null;
  is?: 'me' | 'fix' | 'done';
  /** The note it answers. */
  to?: string;
  /** Who writes, in the tree. */
  who?: string;
  /** What it's about, when it isn't a person. */
  on?: { what: 'picture' | 'place' | 'story' | 'question'; id?: string; title: string };
  /** An agent wrote it. */
  agent?: boolean;
  /** Our server checked that it comes from whoever keeps the tree. */
  own?: boolean;
}
export type NewNote = Omit<Note, 'id' | 'at' | 'own'>;
