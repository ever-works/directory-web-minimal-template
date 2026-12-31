import fuzzysort from 'fuzzysort';

/** A fixed navigation destination or the in-document chat trigger. */
interface DirectoryCommand {
    label: string;
    href: string;
}

/** Rank only the available commands. Directory result ranking stays independent. */
export function directoryCommands(query: string, chatHref?: string): DirectoryCommand[] {
    const commands: DirectoryCommand[] = [];
    if (chatHref) {
        if (chatHref === '#directory-chat') commands.push({ label: 'Open AI chat', href: chatHref });
        commands.push(
            { label: 'Open AI chat page', href: '/chat' },
            { label: 'Open AI chat with canvas', href: '/chat/canvas' }
        );
    }
    commands.push(
        { label: 'Browse all items', href: '/' },
        { label: 'Browse categories', href: '/categories' },
        { label: 'Browse tags', href: '/tags' }
    );
    const term = query.trim().replace(/^>/, '').trim();
    return term ? fuzzysort.go(term, commands, { key: 'label', threshold: 0.3 }).map((match) => match.obj) : commands;
}
