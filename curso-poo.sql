-- Rode DEPOIS de criar sua conta e virar professor (passo 3 do LEIA-ME).
-- Troque o e-mail abaixo pelo seu.
do $curso$
declare prof uuid; c bigint; a bigint;
begin
  select id into prof from public.perfis where email = 'lazaro@gmail.com' and papel = 'professor';
  if prof is null then raise exception 'Professor não encontrado: confira o e-mail e o passo 3'; end if;
  insert into public.cursos (professor, titulo, descricao, horas, publicado)
  values (prof, 'Programação Orientada a Objetos', 'Os pilares da POO com exemplos em Java.', 8, true) returning id into c;

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 1, 'Classes e objetos', 'A programação orientada a objetos organiza o programa em **objetos**. A **classe** é o molde e o **objeto** é o que se cria a partir dele.

```
class Aluno {
    String nome;
}

Aluno a = new Aluno();
a.nome = "Ana";
```

Aqui `Aluno` é a classe e `a` é uma referência para um objeto criado com `new`.', 'codigo', 'Crie a classe `Aluno` com o atributo `String nome` e o método `apresentar()`, que retorna `"Sou " + nome`.', 'class Aluno {
    // escreva aqui
}') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'O método deve ser do tipo String e usar return.', 'public class Main {
    public static void main(String[] args) {
        Aluno a = new Aluno();
        a.nome = "Ana";
        System.out.println(a.apresentar());
        Aluno b = new Aluno();
        b.nome = "Caio";
        System.out.println(b.apresentar());
    }
}', 'Sou Ana
Sou Caio');

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 2, 'Atributos e métodos', '**Atributos** guardam o estado do objeto. **Métodos** definem o que ele faz.

```
class Conta {
    double saldo;

    void depositar(double valor) {
        saldo = saldo + valor;
    }
}
```', 'codigo', 'Complete a classe `Conta` com o método `depositar(double valor)`, que soma o valor ao `saldo`.', 'class Conta {
    double saldo;

    // escreva o método depositar
}') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'O método é void e altera o atributo saldo.', 'public class Main {
    public static void main(String[] args) {
        Conta c = new Conta();
        c.depositar(50);
        c.depositar(25.5);
        System.out.println(c.saldo);
    }
}', '75.5');

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 3, 'Construtores', 'O **construtor** roda no momento do `new` e prepara o objeto. Tem o mesmo nome da classe e não declara tipo de retorno.

```
class Aluno {
    String nome;

    Aluno(String nome) {
        this.nome = nome;
    }
}
```

`this.nome` é o atributo do objeto. `nome` sozinho é o parâmetro.', 'codigo', 'Crie um construtor em `Carro` que receba `modelo` (String) e `ano` (int) e guarde os dois nos atributos.', 'class Carro {
    String modelo;
    int ano;

    // escreva o construtor
}') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'O construtor se chama Carro, não tem retorno e usa this.', 'public class Main {
    public static void main(String[] args) {
        Carro c = new Carro("Fusca", 1970);
        System.out.println(c.modelo + " " + c.ano);
    }
}', 'Fusca 1970');

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 4, 'Encapsulamento', '**Encapsular** é esconder o estado e expor só operações seguras. Atributos ficam `private` e o acesso passa por métodos.

```
class Conta {
    private double saldo;

    public double getSaldo() {
        return saldo;
    }

    public void sacar(double v) {
        if (v > 0 && v <= saldo) saldo -= v;
    }
}
```', 'codigo', 'Deixe `saldo` privado. Crie `depositar(double v)`, `sacar(double v)` e `getSaldo()`. Ignore valores menores ou iguais a zero e saques maiores que o saldo.', 'class Conta {
    double saldo;

}') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'Use private no atributo e if nos métodos.', 'public class Main {
    public static void main(String[] args) {
        Conta c = new Conta();
        c.depositar(100);
        c.depositar(-50);
        c.sacar(500);
        c.sacar(-10);
        c.sacar(30);
        System.out.println(c.getSaldo());
        try {
            int m = Conta.class.getDeclaredField("saldo").getModifiers();
            System.out.println(java.lang.reflect.Modifier.isPrivate(m) ? "saldo privado" : "saldo exposto");
        } catch (NoSuchFieldException e) {
            System.out.println("atributo saldo não encontrado");
        }
    }
}', '70.0
saldo privado');

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 5, 'Herança', 'Com **herança**, uma subclasse reaproveita atributos e métodos de uma superclasse usando `extends`. A relação é do tipo "é um".

```
class Animal {
    void dormir() { System.out.println("Zzz"); }
}

class Cachorro extends Animal {
    void latir() { System.out.println("Au"); }
}
```', 'codigo', 'Faça `Cachorro` herdar de `Animal` e adicione o método `latir()`, que imprime `Au`.', 'class Animal {
    void dormir() {
        System.out.println("Zzz");
    }
}

class Cachorro {

}') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'Use extends Animal.', 'public class Main {
    public static void main(String[] args) {
        Animal a = new Cachorro();
        a.dormir();
        new Cachorro().latir();
    }
}', 'Zzz
Au');

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 6, 'Polimorfismo', '**Polimorfismo** permite que a mesma chamada tenha comportamentos diferentes. A subclasse **sobrescreve** o método.

```
class Animal {
    String som() { return "..."; }
}

class Gato extends Animal {
    @Override
    String som() { return "Miau"; }
}

Animal a = new Gato();
System.out.println(a.som());
```', 'codigo', 'Crie `Gato` e `Vaca`, subclasses de `Animal`, sobrescrevendo `som()` para retornar `Miau` e `Muu`.', 'class Animal {
    String som() {
        return "...";
    }
}

// crie Gato e Vaca aqui') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'Cada subclasse declara o mesmo método som().', 'public class Main {
    public static void main(String[] args) {
        Animal[] bichos = { new Gato(), new Vaca(), new Animal() };
        for (Animal b : bichos) System.out.println(b.som());
    }
}', 'Miau
Muu
...');

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 7, 'Classes abstratas', 'Uma classe **abstract** não pode ser instanciada. Ela pode declarar métodos sem corpo, que as subclasses concretas são obrigadas a implementar.

```
abstract class Forma {
    abstract double area();
}

class Quadrado extends Forma {
    double lado;
    double area() { return lado * lado; }
}
```', 'codigo', 'Crie `Retangulo` e `Quadrado`, subclasses de `Forma`. `Retangulo(base, altura)` e `Quadrado(lado)` devem implementar `area()`.', 'abstract class Forma {
    abstract double area();
}

// crie Retangulo e Quadrado aqui') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'Cada classe precisa de um construtor e do método area().', 'public class Main {
    public static void main(String[] args) {
        Forma[] f = { new Retangulo(3, 4), new Quadrado(2) };
        for (Forma x : f) System.out.println(x.area());
    }
}', '12.0
4.0');

  insert into public.aulas (curso_id, ordem, titulo, conteudo, tipo, pergunta, codigo_inicial)
  values (c, 8, 'Interfaces', 'Uma **interface** define um contrato. A classe usa `implements` e pode implementar várias interfaces, mas só estende uma classe.

```
interface Pagavel {
    double valor();
}

class Boleto implements Pagavel {
    public double valor() { return 99.9; }
}
```', 'codigo', 'Crie `Boleto` e `Salario`, que implementam `Pagavel`. `Boleto(valor)` devolve o próprio valor. `Salario(base, bonus)` devolve a soma.', 'interface Pagavel {
    double valor();
}

// crie Boleto e Salario aqui') returning id into a;
  insert into public.gabaritos (aula_id, dica, teste, saida) values (a, 'Métodos de interface precisam ser public na classe.', 'public class Main {
    public static void main(String[] args) {
        Pagavel[] contas = { new Boleto(99.5), new Salario(1000, 200) };
        double total = 0;
        for (Pagavel p : contas) total += p.valor();
        System.out.println(total);
    }
}', '1299.5');
end $curso$;
