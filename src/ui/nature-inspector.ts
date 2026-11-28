import { bindInspectorTabs } from './inspector-tabs';
export function organizeNatureInspector(root:HTMLElement,sections:readonly {name:string;nodes:HTMLElement[]}[]){
  const nav=document.createElement('div');nav.className='nature-tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Propriedades da vegetação');
  const first=root.querySelector('form');if(!first)throw new Error('Inspetor sem formulário.');
  first.before(nav);
  sections.forEach(({name,nodes},index)=>{
    const id='nature-panel-'+index,button=document.createElement('button');button.type='button';button.id='nature-tab-'+index;button.setAttribute('role','tab');button.setAttribute('aria-controls',id);button.setAttribute('aria-selected',String(index===0));button.tabIndex=index===0?0:-1;button.textContent=name;nav.append(button);
    const panel=document.createElement('section');panel.id=id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);panel.className='nature-panel';panel.hidden=index!==0;
    // Keep controls belonging to the same form in that form even when tabbed.
    first.append(panel);for(const node of nodes)panel.append(node);
  });
  bindInspectorTabs(root);
}
export function labelFor(id:string):HTMLElement{
  const label=document.getElementById(id)?.closest('label');if(!label)throw new Error('Campo ausente: '+id);return label;
}
export function natureNode(id:string):HTMLElement{
  const node=document.getElementById(id);if(!node)throw new Error('Controle ausente: '+id);return node;
}
