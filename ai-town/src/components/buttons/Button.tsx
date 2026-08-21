import clsx from 'clsx';
import { MouseEventHandler, ReactNode } from 'react';

export default function Button(props: {
  className?: string;
  href?: string;
  imgUrl: string;
  onClick?: MouseEventHandler;
  plain?: boolean;
  title?: string;
  children: ReactNode;
}) {
  const className = clsx(
    props.plain ? 'town-footer-action-link pointer-events-auto' : 'button text-white shadow-solid text-xl pointer-events-auto',
    props.className,
  );
  const content = (
    props.plain ? (
      <span className="town-footer-action-text">{props.children}</span>
    ) : (<>
      <div className="inline-block bg-clay-700">
        <span>
          <div className="inline-flex h-full items-center gap-4">
            <img className="w-4 h-4 sm:w-[30px] sm:h-[30px]" src={props.imgUrl} alt="" aria-hidden="true" />
            {props.children}
          </div>
        </span>
      </div>
    </>)
  );

  if (props.href) {
    return <a className={className} href={props.href} title={props.title}>{content}</a>;
  }

  return (
    <button type="button" className={className} title={props.title} onClick={props.onClick}>
      {content}
    </button>
  );
}
