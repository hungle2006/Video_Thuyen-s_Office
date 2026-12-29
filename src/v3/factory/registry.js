// Research registry, not an installed provider list. Repo license != model/data/API rights.
// Reviewed from the upstream repository metadata and README, 2026-12-29.
const rows=[
 ['opencreator','01_research','krillinai/OpenCreator','Apache-2.0','TypeScript','Script, translation, agent workspace','pattern_only','Separate creator workflow; no upstream runtime installed'],
 ['social_research','01_research','ScrapeCreators/social-media-research-skills','MIT','Python','Trends, outliers, comments, competitor evidence','credentials_required','ScrapeCreators API key required; quota and platform terms must be reviewed'],
 ['deep_research','01_research','LearningCircuit/local-deep-research','MIT','Python','Multi-source research and private document RAG','not_installed','Run isolated; local model and search backend need evaluation'],
 ['flux_klein','02_media','black-forest-labs/flux2','Apache-2.0','Python','Original images and thumbnail candidates','hardware_benchmark_required','4B official model card ~13GB VRAM; 6GB laptop needs separate quantized/offload benchmark; no 9B substitution'],
 ['kokoro','02_media','hexgrad/kokoro','Apache-2.0','Python inference','Text to speech','language_benchmark_required','Upstream Vietnamese not qualified; distinct VI model/license needed'],
 ['ace_step','02_media','ACE-Music/ACE-Step-1.5','MIT','Python','Original music candidate provider','not_installed','Reference only; no music execution, sampling or downloading here'],
 ['short_factory','03_video','YILS-LIN/short-video-factory','AGPL-3.0','TypeScript','Batch montage, subtitle and voice workflow','pattern_only','Closest video title match; independent implementation only'],
 ['shorts_generator','03_video','Anil-matcha/AI-Youtube-Shorts-Generator','MIT','Python','Clip highlights, speech transcription, vertical crop','pattern_only','Owner-provided media only; ranking may require model API'],
 ['podcastfy','04_distribution','souzatharsis/podcastfy','Apache-2.0','Python','Two-speaker transcript and speech','not_installed','TTS/LLM providers and language quality need review'],
 ['social_agent','04_distribution','langchain-ai/social-media-agent','MIT','TypeScript','Post drafts, review and scheduling','archived_reference','Archived upstream; do not install; OAuth and approval for actual posting']
];
const revisions=Object.freeze({
 "krillinai/OpenCreator": "bd493a81459e29371c892b728a8f077a7d658fd8",
 "ScrapeCreators/social-media-research-skills": "20905eda7cf7f77c806479e74f0cc7f98be41258",
 "LearningCircuit/local-deep-research": "61a3a9a6727f8dbacef7e6a4743a0032cf8f04b6",
 "black-forest-labs/flux2": "50fe5162777813d869182b139e83b10743caef15",
 "hexgrad/kokoro": "dfb907a02bba8152ca444717ca5d78747ccb4bec",
 "ACE-Music/ACE-Step-1.5": "2e59c9d00d62c86ddb3d3b779203a20663f001f7",
 "YILS-LIN/short-video-factory": "0fc9e8be31d0ed0ea0bdc2b15cbb9d2433819dcb",
 "Anil-matcha/AI-Youtube-Shorts-Generator": "c37c47be524451ce0cb961dcf6d607f15ccf89ff",
 "souzatharsis/podcastfy": "053b54a0917e35edb2808049499292361ccaae7b",
 "langchain-ai/social-media-agent": "c04b0f0d309d07dd40afafd52fd1323771bafe70"
});
export const providers=Object.freeze(rows.map(([id,stage,repo,license,language,capability,status,blocker])=>Object.freeze({id,stage,repo,url:'https://github.com/'+repo,repoLicense:license,reviewedRevision:revisions[repo],language,capability,status,blocker,executionEnabled:false,verifiedDate:'2026-12-29'})));
export const localCapabilities=Object.freeze({specifyClarify:true,sourceEvidence:true,workflowPlanning:true,providerExecution:false,episodeHandoff:true,offlineStillRender:true,ffmpegAssembly:true,subtitleSidecar:true,actualSocialPublication:false,automatedStockSearch:false});
