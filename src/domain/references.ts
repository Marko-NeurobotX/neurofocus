/**
 * Bibliography for the Science section. Every DOI was verified against Crossref
 * (see docs/research-framework.md). Language-neutral; explanations live in i18n.
 */
export interface Reference {
  id: string;
  authors: string;
  year: number;
  title: string;
  journal: string;
  doi?: string;
  /** What the source supports in NeuroFocus. */
  role: "paradigm" | "review" | "critical" | "measurement" | "context";
}

export const REFERENCES: Reference[] = [
  { id: "diamond2013", authors: "Diamond, A.", year: 2013, title: "Executive functions", journal: "Annual Review of Psychology, 64, 135–168", doi: "10.1146/annurev-psych-113011-143750", role: "review" },
  { id: "stroop1935", authors: "Stroop, J. R.", year: 1935, title: "Studies of interference in serial verbal reactions", journal: "Journal of Experimental Psychology, 18(6), 643–662", doi: "10.1037/h0054651", role: "paradigm" },
  { id: "verbruggen2008", authors: "Verbruggen, F., & Logan, G. D.", year: 2008, title: "Automatic and controlled response inhibition: Associative learning in the go/no-go and stop-signal paradigms", journal: "Journal of Experimental Psychology: General, 137(4), 649–672", doi: "10.1037/a0013170", role: "paradigm" },
  { id: "ophir2009", authors: "Ophir, E., Nass, C., & Wagner, A. D.", year: 2009, title: "Cognitive control in media multitaskers", journal: "PNAS, 106(37), 15583–15587", doi: "10.1073/pnas.0903620106", role: "context" },
  { id: "wilmer2017", authors: "Wilmer, H. H., Sherman, L. E., & Chein, J. M.", year: 2017, title: "Smartphones and cognition: A review of research exploring the links between mobile technology habits and cognitive functioning", journal: "Frontiers in Psychology, 8, 605", doi: "10.3389/fpsyg.2017.00605", role: "context" },
  { id: "simons2016", authors: "Simons, D. J., et al.", year: 2016, title: "Do “brain-training” programs work?", journal: "Psychological Science in the Public Interest, 17(3), 103–186", doi: "10.1177/1529100616661983", role: "critical" },
  { id: "melby2016", authors: "Melby-Lervåg, M., Redick, T. S., & Hulme, C.", year: 2016, title: "Working memory training does not improve performance on measures of intelligence or other measures of “far transfer”", journal: "Perspectives on Psychological Science, 11(4), 512–534", doi: "10.1177/1745691616635612", role: "critical" },
  { id: "macleod1991", authors: "MacLeod, C. M.", year: 1991, title: "Half a century of research on the Stroop effect: An integrative review", journal: "Psychological Bulletin, 109(2), 163–203", doi: "10.1037/0033-2909.109.2.163", role: "review" },
  { id: "treisman1980", authors: "Treisman, A. M., & Gelade, G.", year: 1980, title: "A feature-integration theory of attention", journal: "Cognitive Psychology, 12(1), 97–136", doi: "10.1016/0010-0285(80)90005-5", role: "paradigm" },
  { id: "wolfe1994", authors: "Wolfe, J. M.", year: 1994, title: "Guided Search 2.0: A revised model of visual search", journal: "Psychonomic Bulletin & Review, 1(2), 202–238", doi: "10.3758/BF03200774", role: "paradigm" },
  { id: "robertson1997", authors: "Robertson, I. H., et al.", year: 1997, title: "‘Oops!’: Performance correlates of everyday attentional failures in traumatic brain injured and normal subjects", journal: "Neuropsychologia, 35(6), 747–758", doi: "10.1016/S0028-3932(97)00015-8", role: "paradigm" },
  { id: "mackworth1948", authors: "Mackworth, N. H.", year: 1948, title: "The breakdown of vigilance during prolonged visual search", journal: "Quarterly Journal of Experimental Psychology, 1(1), 6–21", doi: "10.1080/17470214808416738", role: "paradigm" },
  { id: "rosvold1956", authors: "Rosvold, H. E., et al.", year: 1956, title: "A continuous performance test of brain damage", journal: "Journal of Consulting Psychology, 20(5), 343–350", doi: "10.1037/h0043220", role: "paradigm" },
  { id: "kessels2000", authors: "Kessels, R. P. C., et al.", year: 2000, title: "The Corsi block-tapping task: Standardization and normative data", journal: "Applied Neuropsychology, 7(4), 252–258", doi: "10.1207/S15324826AN0704_8", role: "paradigm" },
  { id: "berch1998", authors: "Berch, D. B., Krikorian, R., & Huha, E. M.", year: 1998, title: "The Corsi block-tapping task: Methodological and theoretical considerations", journal: "Brain and Cognition, 38(3), 317–338", doi: "10.1006/brcg.1998.1039", role: "review" },
  { id: "kirchner1958", authors: "Kirchner, W. K.", year: 1958, title: "Age differences in short-term retention of rapidly changing information", journal: "Journal of Experimental Psychology, 55(4), 352–358", doi: "10.1037/h0043688", role: "paradigm" },
  { id: "owen2005", authors: "Owen, A. M., et al.", year: 2005, title: "N-back working memory paradigm: A meta-analysis of normative functional neuroimaging studies", journal: "Human Brain Mapping, 25(1), 46–59", doi: "10.1002/hbm.20131", role: "review" },
  { id: "kane2007", authors: "Kane, M. J., et al.", year: 2007, title: "Working memory, attention control, and the n-back task: A question of construct validity", journal: "JEP: Learning, Memory, and Cognition, 33(3), 615–622", doi: "10.1037/0278-7393.33.3.615", role: "critical" },
  { id: "jaeggi2008", authors: "Jaeggi, S. M., et al.", year: 2008, title: "Improving fluid intelligence with training on working memory", journal: "PNAS, 105(19), 6829–6833", doi: "10.1073/pnas.0801268105", role: "paradigm" },
  { id: "wessel2018", authors: "Wessel, J. R.", year: 2018, title: "Prepotent motor activity and inhibitory control demands in different variants of the go/no-go paradigm", journal: "Psychophysiology, 55(3), e12871", doi: "10.1111/psyp.12871", role: "paradigm" },
  { id: "rogers1995", authors: "Rogers, R. D., & Monsell, S.", year: 1995, title: "Costs of a predictable switch between simple cognitive tasks", journal: "JEP: General, 124(2), 207–231", doi: "10.1037/0096-3445.124.2.207", role: "paradigm" },
  { id: "meiran1996", authors: "Meiran, N.", year: 1996, title: "Reconfiguration of processing mode prior to task performance", journal: "JEP: Learning, Memory, and Cognition, 22(6), 1423–1442", doi: "10.1037/0278-7393.22.6.1423", role: "paradigm" },
  { id: "monsell2003", authors: "Monsell, S.", year: 2003, title: "Task switching", journal: "Trends in Cognitive Sciences, 7(3), 134–140", doi: "10.1016/S1364-6613(03)00028-7", role: "review" },
  { id: "kiesel2010", authors: "Kiesel, A., et al.", year: 2010, title: "Control and interference in task switching — A review", journal: "Psychological Bulletin, 136(5), 849–874", doi: "10.1037/a0019842", role: "review" },
  { id: "eriksen1974", authors: "Eriksen, B. A., & Eriksen, C. W.", year: 1974, title: "Effects of noise letters upon the identification of a target letter in a nonsearch task", journal: "Perception & Psychophysics, 16(1), 143–149", doi: "10.3758/BF03203267", role: "paradigm" },
  { id: "salthouse1996", authors: "Salthouse, T. A.", year: 1996, title: "The processing-speed theory of adult age differences in cognition", journal: "Psychological Review, 103(3), 403–428", doi: "10.1037/0033-295X.103.3.403", role: "paradigm" },
  { id: "berg1948", authors: "Berg, E. A.", year: 1948, title: "A simple objective technique for measuring flexibility in thinking", journal: "Journal of General Psychology, 39(1), 15–22", doi: "10.1080/00221309.1948.9918159", role: "paradigm" },
  { id: "miyake2000", authors: "Miyake, A., et al.", year: 2000, title: "The unity and diversity of executive functions and their contributions to complex “frontal lobe” tasks", journal: "Cognitive Psychology, 41(1), 49–100", doi: "10.1006/cogp.1999.0734", role: "review" },
  { id: "carpenter1990", authors: "Carpenter, P. A., Just, M. A., & Shell, P.", year: 1990, title: "What one intelligence test measures: A theoretical account of the processing in the Raven Progressive Matrices Test", journal: "Psychological Review, 97(3), 404–431", doi: "10.1037/0033-295X.97.3.404", role: "context" },
  { id: "ratcliff1993", authors: "Ratcliff, R.", year: 1993, title: "Methods for dealing with reaction time outliers", journal: "Psychological Bulletin, 114(3), 510–532", doi: "10.1037/0033-2909.114.3.510", role: "measurement" },
  { id: "anwyl2021", authors: "Anwyl-Irvine, A., et al.", year: 2021, title: "Realistic precision and accuracy of online experiment platforms, web browsers, and devices", journal: "Behavior Research Methods, 53, 1407–1425", doi: "10.3758/s13428-020-01501-5", role: "measurement" },
  { id: "bridges2020", authors: "Bridges, D., et al.", year: 2020, title: "The timing mega-study: Comparing a range of experiment generators, both lab-based and online", journal: "PeerJ, 8, e9414", doi: "10.7717/peerj.9414", role: "measurement" },
  { id: "okabe2008", authors: "Okabe, M., & Ito, K.", year: 2008, title: "Color Universal Design (CUD): How to make figures and presentations that are friendly to colorblind people", journal: "Web guide (not peer-reviewed)", role: "measurement" },
];

const byId = new Map(REFERENCES.map((r) => [r.id, r]));
export function getReference(id: string) {
  const r = byId.get(id);
  if (!r) throw new Error(`Unknown reference ${id}`);
  return r;
}
